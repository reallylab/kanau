// Progress page data. Everything is derived from study/ on each call (CLAUDE.md §1.1): graded
// answers from practice/assessment files, mastery from syllabus/<subject>.md. Nothing is stored.
import type { GradedItem, MasteryTopic, Progress } from "../lib/vault-types.ts"
import { readText, walk } from "./fs.ts"
import { splitFrontmatter } from "./markdown.ts"
import { gradedItems } from "./practice.ts"
import { CONFLICT } from "./sync.ts"
import { readSubjects } from "./profile.ts"

const TOPIC = /^\s*[-*]\s*\[([^\]]+)\]\s*(.*?)\s*[—–-]+\s*mastery:\s*(\d)\s*\/\s*5(?:\s*[—–-]+\s*last:\s*(\S+))?/i

/** Parse `syllabus/<subject>.md` topic lines (docs/study-format.md §Syllabus). */
export function parseSyllabus(source: string): MasteryTopic[] {
  const topics: MasteryTopic[] = []
  let area = ""
  for (const line of splitFrontmatter(source).body.split("\n")) {
    const h = /^##\s+(.+?)\s*$/.exec(line)
    if (h) {
      area = h[1]
      continue
    }
    const m = TOPIC.exec(line)
    if (m) {
      const last = m[4] && /^\d{4}-\d{2}-\d{2}$/.test(m[4]) ? m[4] : null
      topics.push({ area, slug: m[1], title: m[2] || m[1], mastery: Number(m[3]), last })
    }
  }
  return topics
}

export async function getProgress(): Promise<Progress> {
  "use server"
  const subjects = await readSubjects()
  const files = (await walk("practice")).filter((f) => f.endsWith(".md") && !CONFLICT.test(f))
  const items: GradedItem[] = []
  for (const file of files) {
    const source = await readText(file)
    if (source) items.push(...gradedItems(file, source))
  }
  items.sort((a, b) => a.date.localeCompare(b.date))
  const mastery: Progress["mastery"] = {}
  for (const s of subjects) {
    const source = await readText(`syllabus/${s.id}.md`)
    mastery[s.id] = source ? parseSyllabus(source) : []
  }
  return { subjects: subjects.map((s) => ({ id: s.id, name: s.name })), items, mastery }
}
