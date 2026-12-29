// Practice / assessment files: parse into questions, write answers, update statuses.
// Format: docs/study-format.md §Practice / assessment files
import { promises as fs } from "node:fs"
import path from "node:path"
import type { Answer, GradedItem, GradeResult, PracticeSet, Question, QuestionStatus } from "../lib/vault-types.ts"
import { readText, resolveStudyPath, writeAtomic } from "./fs.ts"
import { firstHeading, renderMarkdown, splitFrontmatter } from "./markdown.ts"

const QUESTION_HEADING = /^## (Q\d+)\s*\{#([\w-]+)([^}]*)\}\s*$/
const OPTION = /^\s*[-*]\s*\(([a-z0-9]+)\)\s+(.*)$/i
const STATUSES: QuestionStatus[] = ["open", "answered", "grading", "graded"]

type RawQuestion = { label: string; id: string; attrs: Record<string, string>; lines: string[] }

function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [, k, v] of s.matchAll(/(\w+)=([\w-]+)/g)) out[k] = v
  return out
}

function splitBody(body: string) {
  const intro: string[] = []
  const tail: string[] = []
  const questions: RawQuestion[] = []
  let current: RawQuestion | null = null
  let inTail = false
  for (const line of body.split("\n")) {
    const q = QUESTION_HEADING.exec(line)
    if (q) {
      current = { label: q[1], id: q[2], attrs: parseAttrs(q[3]), lines: [] }
      questions.push(current)
      inTail = false
    } else if (/^## /.test(line) && current) {
      current = null
      inTail = true
      tail.push(line)
    } else if (inTail) tail.push(line)
    else if (current) current.lines.push(line)
    else intro.push(line)
  }
  return { intro: intro.join("\n"), questions, tail: tail.join("\n") }
}

/** Split a question's lines into prompt and `### Answer|Feedback|Verification` parts. */
function subsections(lines: string[]): Record<string, string> {
  const parts: Record<string, string[]> = { prompt: [] }
  let key = "prompt"
  for (const line of lines) {
    const h = /^### (Answer|Feedback|Verification)\s*$/i.exec(line)
    if (h) {
      key = h[1].toLowerCase()
      parts[key] = []
    } else parts[key].push(line)
  }
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.join("\n").trim()]))
}

const unquote = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/^> ?/, ""))
    .join("\n")
    .trim()

function stripComments(s: string): string {
  return s.replace(/<!--[\s\S]*?-->/g, "").trim()
}

export function parseAnswer(text: string): Answer | null {
  if (!stripComments(text)) return null
  const at = /<!--\s*answered:\s*([^\s>]+)\s*-->/.exec(text)?.[1] ?? null
  const response = /\*\*Response:\*\*([\s\S]*?)(?=\n\*\*Confidence:\*\*|$)/.exec(text)?.[1] ?? ""
  const confidence = /\*\*Confidence:\*\*\s*(\d+)/.exec(text)?.[1]
  const justification = /\*\*Justification:\*\*([\s\S]*)$/.exec(text)?.[1] ?? ""
  return {
    answeredAt: at,
    response: unquote(response),
    confidence: confidence === undefined ? null : Number(confidence),
    justification: unquote(stripComments(justification)),
  }
}

function toQuestion(raw: RawQuestion, docPath: string): Question {
  const parts = subsections(raw.lines)
  const type = raw.attrs.type ?? "short"
  const status = (STATUSES as string[]).includes(raw.attrs.status ?? "")
    ? (raw.attrs.status as QuestionStatus)
    : "open"
  const options: Question["options"] = []
  const promptLines: string[] = []
  for (const line of parts.prompt.split("\n")) {
    const m = type === "choice" ? OPTION.exec(line) : null
    if (m) options.push({ key: m[1], html: renderMarkdown(m[2], docPath).replace(/^<p>|<\/p>\s*$/g, "") })
    else promptLines.push(line)
  }
  const feedback = stripComments(parts.feedback ?? "")
  const verification = stripComments(parts.verification ?? "")
  return {
    id: raw.id,
    label: raw.label,
    type,
    status,
    promptHtml: renderMarkdown(promptLines.join("\n"), docPath),
    options,
    answer: parseAnswer(parts.answer ?? ""),
    // `breaks`: tutors often put **Result:** and **Calibration:** on consecutive lines.
    feedbackHtml: feedback ? renderMarkdown(feedback, docPath, { breaks: true }) : null,
    verificationHtml: verification ? renderMarkdown(verification, docPath, { breaks: true }) : null,
  }
}

export async function loadPractice(rel: string): Promise<PracticeSet | null> {
  const source = await readText(rel)
  if (source === null) return null
  const { frontmatter, body } = splitFrontmatter(source)
  const { intro, questions, tail } = splitBody(body)
  return {
    path: rel,
    title: String(frontmatter.title ?? firstHeading(body) ?? path.posix.basename(rel, ".md")),
    frontmatter,
    // The page header already shows the title: drop the file's leading `# Title`.
    introHtml: renderMarkdown(intro.replace(/^\s*# .*\n?/, ""), rel),
    questions: questions.map((q) => toQuestion(q, rel)),
    summaryHtml: tail.trim() ? renderMarkdown(tail, rel) : null,
  }
}

const RESULTS: GradeResult[] = ["correct", "partial", "incorrect", "uncertain"]

/** Graded answers in one practice/assessment file, for the Progress page. */
export function gradedItems(rel: string, source: string): GradedItem[] {
  const { frontmatter, body } = splitFrontmatter(source)
  const kind = frontmatter.kind === "assessment" ? "assessment" : "practice"
  const subject = String(frontmatter.subject ?? "")
  const created = /^\d{4}-\d{2}-\d{2}/.exec(String(frontmatter.created ?? ""))?.[0] ?? null
  const items: GradedItem[] = []
  for (const raw of splitBody(body).questions) {
    if (raw.attrs.status !== "graded") continue
    const parts = subsections(raw.lines)
    const feedback = parts.feedback ?? ""
    const result = /\*\*Result:\*\*\s*([\w-]+)/i.exec(feedback)?.[1]?.toLowerCase() as GradeResult | undefined
    if (!result || !RESULTS.includes(result)) continue
    const answer = parseAnswer(parts.answer ?? "")
    const date = answer?.answeredAt?.slice(0, 10) ?? created
    if (!date) continue
    items.push({
      subject,
      kind,
      file: rel,
      question: raw.id,
      date,
      confidence: answer?.confidence ?? null,
      result,
      calibration: /\*\*Calibration:\*\*\s*([\w-]+)/i.exec(feedback)?.[1]?.toLowerCase() ?? null,
      // `slug:` per the skills; early assessment files wrote `tag:` instead.
      slug: /<!--[^>]*?\b(?:slug|tag):\s*([\w-]+)/.exec(parts.prompt)?.[1] ?? null,
    })
  }
  return items
}

/**
 * Read-modify-write that refuses to clobber a concurrent write (e.g. a grading run editing
 * feedback in the same file): the mtime is re-checked right before the atomic rename.
 */
export async function updateFile(rel: string, change: (source: string) => string): Promise<void> {
  const abs = await resolveStudyPath(rel)
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await fs.stat(abs)
    const source = await fs.readFile(abs, "utf8")
    const next = change(source)
    if ((await fs.stat(abs)).mtimeMs !== before.mtimeMs) continue
    await writeAtomic(rel, next)
    return
  }
  throw new Error(`${rel} kept changing while saving; try again`)
}

function setHeadingStatus(line: string, status: QuestionStatus): string {
  return /status=[\w-]+/.test(line)
    ? line.replace(/status=[\w-]+/, `status=${status}`)
    : line.replace(/\}\s*$/, ` status=${status}}`)
}

/** Recompute the set-level `status` in frontmatter from the question statuses. */
function syncSetStatus(source: string): string {
  const statuses = [...source.matchAll(/^## Q\d+\s*\{#[^}]*\}/gm)].map(
    (m) => /status=([\w-]+)/.exec(m[0])?.[1] ?? "open",
  )
  const set = statuses.every((s) => s === "open")
    ? "open"
    : statuses.every((s) => s === "graded")
      ? "graded"
      : "in-progress"
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)
  if (!fm) return source
  const inner = /^status:.*$/m.test(fm[1]) ? fm[1].replace(/^status:.*$/m, `status: ${set}`) : `${fm[1]}\nstatus: ${set}`
  return source.replace(fm[0], `---\n${inner}\n---`)
}

/** Apply `edit` to the lines of question `qid` (heading included at index 0). */
function editQuestion(source: string, qid: string, edit: (lines: string[]) => string[]): string {
  const lines = source.split("\n")
  const start = lines.findIndex((l) => {
    const m = QUESTION_HEADING.exec(l)
    return m !== null && m[2] === qid
  })
  if (start === -1) throw new Error(`Question ${qid} not found`)
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l))
  if (end === -1) end = lines.length
  const block = edit(lines.slice(start, end))
  return syncSetStatus([...lines.slice(0, start), ...block, ...lines.slice(end)].join("\n"))
}

export function questionStatus(source: string, qid: string): QuestionStatus | null {
  for (const line of source.split("\n")) {
    const m = QUESTION_HEADING.exec(line)
    if (m && m[2] === qid) return (parseAttrs(m[3]).status as QuestionStatus) ?? "open"
  }
  return null
}

export async function setQuestionStatus(
  rel: string,
  qid: string,
  status: QuestionStatus,
  onlyIf?: QuestionStatus,
): Promise<void> {
  await updateFile(rel, (source) =>
    onlyIf && questionStatus(source, qid) !== onlyIf
      ? source
      : editQuestion(source, qid, (block) => [setHeadingStatus(block[0], status), ...block.slice(1)]),
  )
}

const quote = (s: string) =>
  s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => (l ? `> ${l}` : ">"))
    .join("\n")

/** Write the user's answer verbatim into the question's `### Answer` slot. */
export async function writeAnswer(
  rel: string,
  qid: string,
  answer: { response: string; confidence: number; justification: string; answeredAt: string },
): Promise<void> {
  // Blank lines keep each part a separate block when the file is rendered as markdown.
  const answerLines = [
    `<!-- answered: ${answer.answeredAt} -->`,
    "**Response:**",
    "",
    quote(answer.response),
    "",
    `**Confidence:** ${answer.confidence}`,
    "",
    "**Justification:**",
    ...(answer.justification.trim() ? ["", quote(answer.justification)] : []),
    "",
  ]
  await updateFile(rel, (source) => {
    const status = questionStatus(source, qid)
    if (status === null) throw new Error(`Question ${qid} not found`)
    if (status !== "open") throw new Error(`${qid} is already answered; answers are never rewritten`)
    return editQuestion(source, qid, (block) => {
      const heading = setHeadingStatus(block[0], "answered")
      const body = block.slice(1)
      const a = body.findIndex((l) => /^### Answer\s*$/i.test(l))
      if (a === -1) {
        const f = body.findIndex((l) => /^### (Feedback|Verification)\s*$/i.test(l))
        const at = f === -1 ? body.length : f
        return [heading, ...body.slice(0, at), "### Answer", ...answerLines, ...body.slice(at)]
      }
      let next = body.findIndex((l, i) => i > a && /^### /.test(l))
      if (next === -1) next = body.length
      return [heading, ...body.slice(0, a + 1), ...answerLines, ...body.slice(next)]
    })
  })
}
