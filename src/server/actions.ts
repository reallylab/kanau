// Server functions for everything the user does in the app (CLAUDE.md §1.7: the app is the only interface).
import {
  CONFIDENCE_LEVELS,
  type PracticeSet,
  type Run,
  type Skill,
  type SubjectConfig,
  type SubjectForm,
  type ConflictChoice,
  type SyncConflict,
  type SyncResult,
  type SyncSettings,
  type SyncStatus,
} from "../lib/vault-types.ts"
import { appendSessionEvent, localTimestamp, readText, statOrNull, walk } from "./fs.ts"
import { loadPractice, questionStatus, writeAnswer } from "./practice.ts"
import { findSubject, readSubjects, saveSubject as writeSubject } from "./profile.ts"
import { cancel, enqueue, listRuns } from "./runner.ts"
import { listShippedStandards, vaultPathOf } from "./standards.ts"
import { configureSync, disableSync, listConflicts, resolveConflict, setSyncOnStart, syncNow, syncStatus } from "./sync.ts"

function practicePath(rel: string): string {
  const clean = rel.replace(/^\/+/, "").replace(/^study\//, "")
  if (!/^practice\/[\w./-]+\.md$/.test(clean) || clean.includes("..")) {
    throw new Error(`Not a practice file: ${rel}`)
  }
  return clean
}

export async function getPractice(rel: string): Promise<PracticeSet | null> {
  "use server"
  return loadPractice(practicePath(rel))
}

export async function submitAnswer(input: {
  path: string
  question: string
  response: string
  confidence: number
  justification: string
}): Promise<Run> {
  "use server"
  const rel = practicePath(input.path)
  if (!input.response.trim()) throw new Error("Answer is empty")
  if (!(CONFIDENCE_LEVELS as readonly number[]).includes(input.confidence)) {
    throw new Error("Pick a confidence level: 0, 30, 50, 70, 90 or 100")
  }
  await writeAnswer(rel, input.question, {
    response: input.response,
    confidence: input.confidence,
    justification: input.justification,
    answeredAt: localTimestamp(),
  })
  await appendSessionEvent(
    `Answered ${input.question.toUpperCase()}: ${rel}`,
    `Confidence ${input.confidence}. Grading queued.`,
  )
  return enqueue("grade", `Grade ${input.question.toUpperCase()} · ${rel.split("/").pop()}`, {
    file: `study/${rel}`,
    question: input.question,
  })
}

export async function retryGrade(path: string, question: string): Promise<Run> {
  "use server"
  const rel = practicePath(path)
  const status = questionStatus((await readText(rel)) ?? "", question)
  if (status !== "answered" && status !== "grading") throw new Error(`${question} is ${status ?? "missing"}`)
  return enqueue("grade", `Grade ${question.toUpperCase()} · ${rel.split("/").pop()}`, {
    file: `study/${rel}`,
    question,
  })
}

export async function startRun(skill: Skill, args: Record<string, string> = {}): Promise<Run> {
  "use server"
  const topic = args.topic?.trim().slice(0, 200)
  if (skill === "plan") return enqueue("plan", "Plan today", {})
  if (skill !== "standard" && skill !== "assess" && skill !== "lesson" && skill !== "practice") {
    throw new Error(`Unknown skill: ${skill}`)
  }
  const subject = await findSubject(args.subject)
  const hasStandard = (await statOrNull(subject.standard)) !== null
  switch (skill) {
    case "standard":
      return enqueue("standard", `Standard · ${subject.name}`, { subject: subject.id })
    case "assess":
      // The standard defines what the assessment measures against.
      if (!hasStandard) throw new Error(`Build the ${subject.name} standard first`)
      return enqueue("assess", `Assessment · ${subject.name}`, { subject: subject.id })
    default: {
      // CLAUDE.md §1.5: assessment comes first.
      if (!subject.assessed) throw new Error(`Assess your ${subject.name} first`)
      const label = `${skill === "lesson" ? "Lesson" : "Practice"} · ${subject.name}${topic ? ` · ${topic}` : ""}`
      return enqueue(skill, label, topic ? { subject: subject.id, topic } : { subject: subject.id })
    }
  }
}

export async function cancelRun(id: string): Promise<boolean> {
  "use server"
  return cancel(id)
}

export async function getRuns(): Promise<Run[]> {
  "use server"
  return listRuns()
}

export type ProfileData = {
  subjects: SubjectConfig[]
  /** Standards already in the vault (`references/…`). */
  standards: string[]
  /** Standards shipped with the app (`standards/…`) not yet copied into the vault. */
  shipped: string[]
}

export async function getProfile(): Promise<ProfileData> {
  "use server"
  const standards = (await walk("references")).filter((f) => /(^|\/)standard[^/]*\.md$/.test(f))
  const shipped = (await listShippedStandards()).filter((s) => !standards.includes(vaultPathOf(s)))
  return { subjects: await readSubjects(), standards, shipped }
}

export async function getSubjects(): Promise<SubjectConfig[]> {
  "use server"
  return readSubjects()
}

export async function saveSubject(form: SubjectForm): Promise<SubjectConfig> {
  "use server"
  const saved = await writeSubject(form)
  const details = [saved.goal && `Goal: ${saved.goal}.`, saved.date && `Date: ${saved.date}.`, `Standard: ${saved.standard}.`]
  await appendSessionEvent(
    `${form.id ? "Subject updated" : "Subject added"}: ${saved.name} (${saved.id})`,
    details.filter(Boolean).join(" "),
  )
  return saved
}

// ── Sync (optional) ──

export async function getSyncStatus(): Promise<SyncStatus> {
  "use server"
  return syncStatus()
}

export async function setupSync(settings: SyncSettings): Promise<SyncStatus> {
  "use server"
  return configureSync(settings)
}

export async function turnOffSync(): Promise<SyncStatus> {
  "use server"
  return disableSync()
}

export async function runSync(): Promise<SyncResult> {
  "use server"
  return syncNow()
}

export async function setSyncStartup(on: boolean): Promise<SyncStatus> {
  "use server"
  return setSyncOnStart(on === true)
}

export async function getSyncConflicts(): Promise<SyncConflict[]> {
  "use server"
  return listConflicts()
}

export async function resolveSyncConflict(copy: string, choice: ConflictChoice): Promise<void> {
  "use server"
  if (choice !== "mine" && choice !== "theirs" && choice !== "both") throw new Error("Unknown choice")
  return resolveConflict(String(copy), choice)
}
