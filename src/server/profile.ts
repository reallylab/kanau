// profile.md: the user's subjects and goals (docs/study-format.md §profile.md).
// This module is the only place that understands both the current `subjects:` format
// and the legacy MEXT format (top-level `exam`, `english`, `japanese`), so old files keep working.
import { parseDocument, type Document } from "yaml"
import type { SubjectConfig, SubjectForm } from "../lib/vault-types.ts"
import { localTimestamp, readText, slugify, writeAtomic } from "./fs.ts"
import { splitFrontmatter } from "./markdown.ts"

export const SUBJECT_ID = /^[a-z][a-z0-9-]{0,39}$/
/** Ids that cannot be subjects: `general` is the attachment bucket for cross-subject material. */
const RESERVED = new Set(["general"])
const DATE = /^\d{4}-\d{2}(-\d{2})?$/
const LEGACY_SUBJECTS: Record<string, string> = { english: "English", japanese: "Japanese" }

function str(v: unknown): string | null {
  return v === undefined || v === null || v === "" ? null : String(v)
}

function list(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String) : []
}

export function defaultStandardPath(id: string): string {
  return `references/${id}/standard.md`
}

function fromEntry(id: string, raw: unknown): SubjectConfig {
  const s = (raw ?? {}) as Record<string, unknown>
  return {
    id,
    name: str(s.name) ?? id,
    goal: str(s.goal),
    date: str(s.date),
    standard: str(s.standard) ?? defaultStandardPath(id),
    assessed: s.assessed === true,
    level: str(s.level ?? s.jlpt),
    weak: list(s.weak),
  }
}

/** Legacy profiles (before subjects were configurable) were MEXT-only. */
function fromLegacy(fm: Record<string, unknown>): SubjectConfig[] {
  const exam = (fm.exam ?? {}) as Record<string, unknown>
  const track = str(exam.track)
  const goal = exam.name
    ? `${exam.name} ${String(exam.category ?? "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`.trim() + (track ? `, ${track} track` : "")
    : null
  return Object.keys(LEGACY_SUBJECTS)
    .filter((id) => fm[id] !== undefined)
    .map((id) => ({
      ...fromEntry(id, fm[id]),
      name: LEGACY_SUBJECTS[id],
      goal: goal ? `${goal}: ${LEGACY_SUBJECTS[id]} test` : null,
      date: str(exam.date),
      standard: `references/mext/standard-${id}.md`,
    }))
}

export function parseSubjects(fm: Record<string, unknown>): SubjectConfig[] {
  const subjects = fm.subjects
  if (subjects && typeof subjects === "object" && !Array.isArray(subjects)) {
    return Object.entries(subjects as Record<string, unknown>)
      .filter(([id]) => SUBJECT_ID.test(id))
      .map(([id, raw]) => fromEntry(id, raw))
  }
  return fromLegacy(fm)
}

export async function readSubjects(): Promise<SubjectConfig[]> {
  const src = await readText("profile.md")
  return src ? parseSubjects(splitFrontmatter(src).frontmatter) : []
}

export async function findSubject(id: string | undefined): Promise<SubjectConfig> {
  const subject = (await readSubjects()).find((s) => s.id === id)
  if (!subject) throw new Error(`Unknown subject: ${id}. Add it on the Profile page first.`)
  return subject
}

function newProfile(): string {
  return `---
kind: profile
created: ${localTimestamp()}
author: app
derived: false
subjects: {}
---

# Profile

Free notes about your goals and preferences. The tutor reads this.
`
}

/**
 * Edit profile.md through the YAML document so comments and layout survive.
 * A legacy profile is converted to the `subjects:` format on its first edit.
 */
async function editProfile(change: (doc: Document) => void): Promise<void> {
  const src = (await readText("profile.md")) ?? newProfile()
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src)
  if (!m) throw new Error("profile.md has no frontmatter")
  const doc = parseDocument(m[1])
  const fm = (doc.toJS() ?? {}) as Record<string, unknown>
  if (!fm.subjects) {
    const legacy = fromLegacy(fm)
    for (const key of ["exam", ...Object.keys(LEGACY_SUBJECTS)]) doc.delete(key)
    doc.set("subjects", doc.createNode(Object.fromEntries(legacy.map((s) => [s.id, toEntry(s)]))))
  }
  change(doc)
  await writeAtomic("profile.md", src.replace(m[0], `---\n${doc.toString().trimEnd()}\n---`))
}

function toEntry(s: SubjectConfig): Record<string, unknown> {
  return {
    name: s.name,
    goal: s.goal,
    date: s.date,
    standard: s.standard,
    assessed: s.assessed,
    level: s.level,
    weak: s.weak,
  }
}

function checkForm(form: SubjectForm): { name: string; goal: string | null; date: string | null; standard: string } {
  const name = form.name.trim()
  if (!name) throw new Error("Give the subject a name")
  if (name.length > 60) throw new Error("Subject name is too long")
  const date = form.date.trim() || null
  if (date && !DATE.test(date)) throw new Error("Date must be YYYY-MM or YYYY-MM-DD")
  const standard = form.standard.trim()
  if (standard && (!/^references\/[\w./-]+\.md$/.test(standard) || standard.includes(".."))) {
    throw new Error("Standard must be a markdown file under references/")
  }
  return { name, goal: form.goal.trim().slice(0, 300) || null, date, standard }
}

/** Add a subject, or edit the user-owned fields (name, goal, date, standard) of an existing one. */
export async function saveSubject(form: SubjectForm): Promise<SubjectConfig> {
  const { name, goal, date, standard } = checkForm(form)
  const existing = await readSubjects()
  let saved: SubjectConfig
  if (form.id) {
    const current = existing.find((s) => s.id === form.id)
    if (!current) throw new Error(`Unknown subject: ${form.id}`)
    saved = { ...current, name, goal, date, standard: standard || current.standard }
  } else {
    // The id names folders (practice/<id>/), so it needs Latin letters: "Chinese (HSK 4)" → chinese-hsk-4.
    if (!/[a-z]/i.test(name)) throw new Error("Include Latin letters in the name, e.g. \"Chinese 中文\"")
    const id = slugify(name).replace(/\./g, "-").replace(/^[^a-z]+/, "").slice(0, 40)
    if (!SUBJECT_ID.test(id) || RESERVED.has(id)) throw new Error("Use a name that starts with a letter")
    if (existing.some((s) => s.id === id)) throw new Error(`A subject called "${id}" already exists`)
    saved = { id, name, goal, date, standard: standard || defaultStandardPath(id), assessed: false, level: null, weak: [] }
  }
  await editProfile((doc) => {
    const entry = doc.getIn(["subjects", saved.id])
    if (entry) {
      // Keep the agent-owned fields (assessed, level, weak) exactly as they are.
      for (const [k, v] of Object.entries({ name, goal, date, standard: saved.standard })) doc.setIn(["subjects", saved.id, k], v)
    } else {
      doc.setIn(["subjects", saved.id], doc.createNode(toEntry(saved)))
    }
  })
  return saved
}

/** Convert a legacy profile in place without changing anything else. Returns true if it changed. */
export async function migrateProfile(): Promise<boolean> {
  const src = await readText("profile.md")
  if (!src || splitFrontmatter(src).frontmatter.subjects) return false
  await editProfile(() => {})
  return true
}
