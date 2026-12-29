// Shapes shared between the server (src/server) and the UI.

export type Frontmatter = Record<string, unknown>

export type DirEntry = {
  name: string
  path: string
  type: "dir" | "doc" | "file"
  title?: string
  kind?: string
  status?: string
  hasNotes?: boolean
}

export type Doc = {
  path: string
  title: string
  frontmatter: Frontmatter
  html: string
}

export type Entry =
  | { type: "dir"; path: string; entries: DirEntry[] }
  | ({ type: "doc" } & Doc)
  | { type: "file"; path: string; mime: string; size: number; notes: Doc | null }
  | { type: "missing"; path: string }

/** A subject id: a lowercase slug declared in profile.md `subjects:` (docs/study-format.md §profile.md). */
export type Subject = string

/** One subject as configured by the user in the app. The agent owns assessed/level/weak. */
export type SubjectConfig = {
  id: Subject
  name: string
  goal: string | null
  date: string | null
  /** Vault path of the target standard, e.g. references/mext/standard-english.md */
  standard: string
  assessed: boolean
  level: string | null
  weak: string[]
}

export type SubjectStatus = SubjectConfig & {
  daysLeft: number | null
  hasStandard: boolean
  /** Fully graded assessment rounds for this subject, oldest first (vault paths). */
  gradedRounds: string[]
}

/** Input of the add/edit subject form. `id` is set when editing, derived from `name` when adding. */
export type SubjectForm = {
  id?: string
  name: string
  goal: string
  date: string
  standard: string
}

export type PracticeSummary = {
  path: string
  title: string
  subject?: string
  kind: string
  status: string
  answered: number
  graded: number
  total: number
}

export type Today = {
  date: string
  hasProfile: boolean
  subjects: SubjectStatus[]
  /** The nearest upcoming deadline across subjects, if any has a date. */
  next: { name: string; goal: string | null; date: string; daysLeft: number } | null
  plan: Doc | null
  openPractice: PracticeSummary[]
  recentSessions: { path: string; date: string }[]
}

// ── Practice files (docs/study-format.md §Practice / assessment files) ──

export const CONFIDENCE_LEVELS = [0, 30, 50, 70, 90, 100] as const
export type Confidence = (typeof CONFIDENCE_LEVELS)[number]

export type QuestionStatus = "open" | "answered" | "grading" | "graded"

export type Answer = {
  answeredAt: string | null
  response: string
  confidence: number | null
  justification: string
}

export type Question = {
  id: string
  label: string
  type: string
  status: QuestionStatus
  promptHtml: string
  options: { key: string; html: string }[]
  answer: Answer | null
  feedbackHtml: string | null
  verificationHtml: string | null
}

export type PracticeSet = {
  path: string
  title: string
  frontmatter: Frontmatter
  introHtml: string
  questions: Question[]
  summaryHtml: string | null
}

// ── Runner ──

export type Skill = "standard" | "assess" | "plan" | "lesson" | "practice" | "grade"

export type RunStatus = "queued" | "running" | "done" | "failed" | "cancelled"

export type Run = {
  id: string
  skill: Skill
  label: string
  /** Adapter id of the agent that ran it, e.g. claude-code. */
  agent?: string
  args: Record<string, string>
  status: RunStatus
  queuedAt: string
  startedAt?: string
  endedAt?: string
  step?: string
  steps: number
  transcript?: string
  error?: string
}

export type HubEvent = { type: "files"; paths: string[] } | { type: "runs"; runs: Run[] }
