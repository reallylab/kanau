// Server functions for everything the user does in the app (CLAUDE.md §1.7: the app is the only interface).
import { parseDocument } from "yaml"
import {
  CONFIDENCE_LEVELS,
  type PracticeSet,
  type Run,
  type Skill,
  type Subject,
} from "../lib/vault-types.ts"
import { appendSessionEvent, localTimestamp, readText, writeAtomic } from "./fs.ts"
import { loadPractice, questionStatus, writeAnswer } from "./practice.ts"
import { cancel, enqueue, listRuns } from "./runner.ts"
import { splitFrontmatter } from "./markdown.ts"

const SUBJECTS: Subject[] = ["english", "japanese"]

function practicePath(rel: string): string {
  const clean = rel.replace(/^\/+/, "").replace(/^study\//, "")
  if (!/^practice\/[\w./-]+\.md$/.test(clean) || clean.includes("..")) {
    throw new Error(`Not a practice file: ${rel}`)
  }
  return clean
}

function subjectOf(v: string | undefined): Subject {
  if (!SUBJECTS.includes(v as Subject)) throw new Error(`Unknown subject: ${v}`)
  return v as Subject
}

async function assessed(subject: Subject): Promise<boolean> {
  const src = await readText("profile.md")
  if (!src) return false
  const s = splitFrontmatter(src).frontmatter[subject] as Record<string, unknown> | undefined
  return s?.assessed === true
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
  switch (skill) {
    case "assess": {
      const subject = subjectOf(args.subject)
      return enqueue("assess", `Assessment · ${subject}`, { subject })
    }
    case "lesson":
    case "practice": {
      const subject = subjectOf(args.subject)
      // CLAUDE.md §1.5: assessment comes first.
      if (!(await assessed(subject))) throw new Error(`Assess your ${subject} first`)
      const label = `${skill === "lesson" ? "Lesson" : "Practice"} · ${subject}${topic ? ` · ${topic}` : ""}`
      return enqueue(skill, label, topic ? { subject, topic } : { subject })
    }
    case "plan":
      return enqueue("plan", "Plan today", {})
    default:
      throw new Error(`Unknown skill: ${skill}`)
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

export type ExamTrack = "humanities" | "science"
export type ProfileForm = { examDate: string; track: ExamTrack | "" }

const TRACK_LABEL: Record<ExamTrack, string> = {
  humanities: "humanities (A, 文科系)",
  science: "science (B, 理科系)",
}

function newProfile(): string {
  return `---
kind: profile
created: ${localTimestamp()}
author: app
derived: false
exam: { name: MEXT, category: research-student, date: 2027-06 }
english: { assessed: false, level: null, weak: [] }
japanese: { assessed: false, jlpt: null, weak: [] }
---

# Profile

## Goal

Pass the English and Japanese tests of the MEXT scholarship exam (Research Student category).
`
}

export async function getProfileForm(): Promise<ProfileForm> {
  "use server"
  const src = await readText("profile.md")
  const exam = (src ? splitFrontmatter(src).frontmatter.exam : null) as Record<string, unknown> | null
  const track = exam?.track === "humanities" || exam?.track === "science" ? exam.track : ""
  return { examDate: exam?.date ? String(exam.date) : "", track }
}

export async function saveProfile(form: ProfileForm): Promise<void> {
  "use server"
  const date = form.examDate.trim()
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(date)) throw new Error("Exam date must be YYYY-MM or YYYY-MM-DD")
  const track = form.track
  if (track !== "" && track !== "humanities" && track !== "science") throw new Error("Track must be humanities or science")
  // A fresh clone has no profile (study/ is gitignored), so the first save creates it.
  const src = (await readText("profile.md")) ?? newProfile()
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src)
  if (!m) throw new Error("profile.md has no frontmatter")
  // Edit through the YAML document so comments and layout survive.
  const doc = parseDocument(m[1])
  doc.setIn(["exam", "date"], date)
  if (track) doc.setIn(["exam", "track"], track)
  await writeAtomic("profile.md", src.replace(m[0], `---\n${doc.toString().trimEnd()}\n---`))
  const trackNote = track ? ` Track: ${TRACK_LABEL[track]}.` : ""
  await appendSessionEvent("Profile updated", `Exam date set to ${date}.${trackNote}`)
}
