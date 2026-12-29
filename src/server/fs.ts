// Node-only filesystem access to the study vault. Never import from browser code.
import { promises as fs } from "node:fs"
import path from "node:path"

export const ROOT_DIR = process.cwd()
// KANAU_STUDY_DIR lets tests run against a scratch vault instead of the real one.
export const STUDY_DIR = path.resolve(ROOT_DIR, process.env.KANAU_STUDY_DIR ?? "study")

/** Resolve a vault-relative path, rejecting anything outside study/ (including via symlinks). */
export async function resolveStudyPath(rel: string): Promise<string> {
  const abs = path.resolve(STUDY_DIR, rel.replace(/^\/+/, ""))
  assertInside(abs, STUDY_DIR)
  try {
    // Compare real paths on both sides: the vault itself may sit behind a symlink (/tmp → /private/tmp).
    assertInside(await fs.realpath(abs), await fs.realpath(STUDY_DIR))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err
  }
  return abs
}

function assertInside(abs: string, base: string) {
  const rel = path.relative(base, abs)
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path escapes study/: ${abs}`)
  }
}

export function toVaultPath(abs: string): string {
  return path.relative(STUDY_DIR, abs).split(path.sep).join("/")
}

export async function readText(rel: string): Promise<string | null> {
  try {
    return await fs.readFile(await resolveStudyPath(rel), "utf8")
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null
    throw err
  }
}

export async function statOrNull(rel: string) {
  try {
    return await fs.stat(await resolveStudyPath(rel))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null
    throw err
  }
}

/** Recursively list vault-relative file paths under a directory, skipping dotfiles. */
export async function walk(rel: string): Promise<string[]> {
  const out: string[] = []
  async function visit(dirRel: string) {
    let entries
    try {
      entries = await fs.readdir(await resolveStudyPath(dirRel), { withFileTypes: true })
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return
      throw err
    }
    for (const e of entries) {
      if (e.name.startsWith(".")) continue
      const child = dirRel ? `${dirRel}/${e.name}` : e.name
      if (e.isDirectory()) await visit(child)
      else if (e.isFile()) out.push(child)
    }
  }
  await visit(rel)
  return out.sort()
}

/** Atomic write: temp file in the same directory, then rename (CLAUDE.md §2). */
export async function writeAtomic(rel: string, content: string | Uint8Array): Promise<void> {
  const abs = await resolveStudyPath(rel)
  await fs.mkdir(path.dirname(abs), { recursive: true })
  const tmp = path.join(path.dirname(abs), `.${path.basename(abs)}.${process.pid}.${Date.now()}.tmp`)
  await fs.writeFile(tmp, content)
  await fs.rename(tmp, abs)
}

export async function exists(rel: string): Promise<boolean> {
  return (await statOrNull(rel)) !== null
}

/** YYYY-MM-DD in local time. */
export function localDate(d = new Date()): string {
  return d.toLocaleDateString("sv-SE")
}

/** ISO 8601 with local offset, e.g. 2026-12-29T09:14:02+07:00. */
export function localTimestamp(d = new Date()): string {
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? "+" : "-"
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, "0")
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(off / 60)}:${pad(off % 60)}`
}

/** Append an event to today's append-only session log (docs/study-format.md §Session log). */
export async function appendSessionEvent(title: string, body = ""): Promise<void> {
  const now = new Date()
  const rel = `sessions/${localDate(now)}.md`
  const existing =
    (await readText(rel)) ??
    `---\nkind: session\ncreated: ${localTimestamp(now)}\nauthor: app\nderived: false\n---\n\n# Session ${localDate(now)}\n`
  const hhmm = localTimestamp(now).slice(11, 16)
  const entry = `\n## ${hhmm} — ${title}\n${body ? `\n${body.trim()}\n` : ""}`
  await writeAtomic(rel, existing.replace(/\s*$/, "\n") + entry)
}

export function slugify(s: string): string {
  return (
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9.]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "file"
  )
}

export const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
}

export function mimeOf(file: string): string {
  return MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream"
}
