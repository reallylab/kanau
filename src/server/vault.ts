// Server functions: read-only access to the study vault (study/).
import path from "node:path"
import type { Dirent } from "node:fs"
import { promises as fs } from "node:fs"
import type { Doc, DirEntry, Entry, PracticeSummary, SubjectStatus, Today } from "../lib/vault-types.ts"
import { mimeOf, readText, resolveStudyPath, statOrNull, walk } from "./fs.ts"
import { firstHeading, renderMarkdown, splitFrontmatter } from "./markdown.ts"

function localDate(d = new Date()): string {
  return d.toLocaleDateString("sv-SE") // YYYY-MM-DD in local time
}

function str(v: unknown): string | undefined {
  return v === undefined || v === null ? undefined : String(v)
}

async function loadDoc(rel: string): Promise<Doc | null> {
  const source = await readText(rel)
  if (source === null) return null
  const { frontmatter, body } = splitFrontmatter(source)
  return {
    path: rel,
    title: str(frontmatter.title) ?? firstHeading(body) ?? path.posix.basename(rel, ".md"),
    frontmatter,
    html: renderMarkdown(body, rel),
  }
}

async function describe(dirRel: string, e: Dirent, names: Set<string>): Promise<DirEntry | null> {
  if (e.name.startsWith(".")) return null
  const rel = dirRel ? `${dirRel}/${e.name}` : e.name
  if (e.isDirectory()) return { name: e.name, path: rel, type: "dir" }
  if (!e.isFile()) return null
  if (e.name.endsWith(".md")) {
    // `paper.pdf.md` is the sidecar of `paper.pdf`: shown with the file, not separately.
    if (names.has(e.name.slice(0, -3))) return null
    const { frontmatter, body } = splitFrontmatter((await readText(rel)) ?? "")
    return {
      name: e.name,
      path: rel,
      type: "doc",
      title: str(frontmatter.title) ?? firstHeading(body),
      kind: str(frontmatter.kind),
      status: str(frontmatter.status),
    }
  }
  return { name: e.name, path: rel, type: "file", hasNotes: names.has(`${e.name}.md`) }
}

export async function readEntry(rel: string): Promise<Entry> {
  "use server"
  const clean = rel.replace(/^\/+|\/+$/g, "")
  const stat = await statOrNull(clean)
  if (!stat) return { type: "missing", path: clean }
  if (stat.isDirectory()) {
    const dirents = await fs.readdir(await resolveStudyPath(clean), { withFileTypes: true })
    const names = new Set(dirents.map((d) => d.name))
    const entries = (await Promise.all(dirents.map((d) => describe(clean, d, names))))
      .filter((e): e is DirEntry => e !== null)
      .sort((a, b) => Number(b.type === "dir") - Number(a.type === "dir") || a.name.localeCompare(b.name))
    return { type: "dir", path: clean, entries }
  }
  if (clean.endsWith(".md")) {
    const doc = await loadDoc(clean)
    return doc ? { type: "doc", ...doc } : { type: "missing", path: clean }
  }
  return {
    type: "file",
    path: clean,
    mime: mimeOf(clean),
    size: stat.size,
    notes: await loadDoc(`${clean}.md`),
  }
}

const QUESTION = /^## Q\d+\s*\{#[^}]*?status=([\w-]+)/gm

async function summarizePractice(rel: string): Promise<PracticeSummary | null> {
  const source = await readText(rel)
  if (source === null) return null
  const { frontmatter, body } = splitFrontmatter(source)
  const statuses = [...body.matchAll(QUESTION)].map((m) => m[1])
  return {
    path: rel,
    title: str(frontmatter.title) ?? firstHeading(body) ?? path.posix.basename(rel, ".md"),
    subject: str(frontmatter.subject),
    kind: str(frontmatter.kind) ?? "practice",
    status: str(frontmatter.status) ?? "open",
    total: statuses.length,
    answered: statuses.filter((s) => s !== "open").length,
    graded: statuses.filter((s) => s === "graded").length,
  }
}

function examInfo(raw: unknown, today: string): Today["exam"] {
  const exam = (raw ?? {}) as Record<string, unknown>
  const label = `MEXT ${str(exam.category) ?? "research-student"}`.replace(/-/g, " ")
  const date = str(exam.date) ?? null
  if (!date) return { label, date: null, daysLeft: null }
  // "2027-06" (day unknown) counts down to the 1st of the month.
  const target = /^\d{4}-\d{2}$/.test(date) ? `${date}-01` : date
  const ms = Date.parse(`${target}T00:00:00`) - Date.parse(`${today}T00:00:00`)
  return { label, date, daysLeft: Number.isNaN(ms) ? null : Math.round(ms / 86_400_000) }
}

async function subject(fm: Record<string, unknown>, name: "english" | "japanese"): Promise<SubjectStatus> {
  const s = (fm[name] ?? {}) as Record<string, unknown>
  return {
    assessed: s.assessed === true,
    level: str(s.level ?? s.jlpt) ?? null,
    hasStandard: (await statOrNull(`references/mext/standard-${name}.md`)) !== null,
  }
}

export async function getToday(): Promise<Today> {
  "use server"
  const date = localDate()
  const profileSrc = await readText("profile.md")
  const fm = profileSrc ? splitFrontmatter(profileSrc).frontmatter : {}

  const practiceFiles = (await walk("practice")).filter((f) => f.endsWith(".md"))
  const openPractice = (await Promise.all(practiceFiles.map(summarizePractice)))
    .filter((p): p is PracticeSummary => p !== null && p.status !== "graded")
    .reverse()

  const recentSessions = (await walk("sessions"))
    .filter((f) => /\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .reverse()
    .slice(0, 7)
    .map((p) => ({ path: p, date: path.posix.basename(p, ".md") }))

  return {
    date,
    exam: examInfo(fm.exam, date),
    hasProfile: profileSrc !== null,
    english: await subject(fm, "english"),
    japanese: await subject(fm, "japanese"),
    plan: await loadDoc(`plans/${date}.md`),
    openPractice,
    recentSessions,
  }
}
