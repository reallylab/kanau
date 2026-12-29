// Shipped standards: read-only packs in the code repo under standards/<pack>/ (e.g. standards/mext/).
// The tutor only reads study/, so picking one copies its whole pack into study/references/<pack>/.
// The copy belongs to the user: it is never overwritten, so app updates can't change it underneath them.
import { promises as fs } from "node:fs"
import path from "node:path"
import { ROOT_DIR, statOrNull, writeAtomic } from "./fs.ts"

export const STANDARDS_DIR = path.resolve(ROOT_DIR, "standards")
const SHIPPED = /^standards\/([a-z0-9][a-z0-9-]*)\/([\w./-]+\.md)$/
const IS_STANDARD = /(^|\/)standard[^/]*\.md$/

async function listFiles(dir: string, rel = ""): Promise<string[]> {
  let entries
  try {
    entries = await fs.readdir(path.join(dir, rel), { withFileTypes: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return []
    throw err
  }
  const out: string[] = []
  for (const e of entries) {
    if (e.name.startsWith(".")) continue
    const child = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...(await listFiles(dir, child)))
    else if (e.isFile()) out.push(child)
  }
  return out.sort()
}

/** Standard files shipped with the app, as `standards/<pack>/<file>.md`. */
export async function listShippedStandards(): Promise<string[]> {
  return (await listFiles(STANDARDS_DIR)).filter((f) => f.includes("/") && IS_STANDARD.test(f)).map((f) => `standards/${f}`)
}

/** Where a shipped standard lands in the vault: standards/mext/x.md → references/mext/x.md. */
export function vaultPathOf(shipped: string): string {
  return shipped.replace(/^standards\//, "references/")
}

export function isShipped(p: string): boolean {
  return SHIPPED.test(p) && !p.includes("..")
}

/**
 * Copy a shipped standard's pack into study/references/<pack>/ (files that already exist are kept as they are)
 * and return the vault path of the standard.
 */
export async function adoptStandard(shipped: string): Promise<string> {
  const m = SHIPPED.exec(shipped)
  if (!m || shipped.includes("..")) throw new Error(`Not a shipped standard: ${shipped}`)
  const pack = m[1]
  const files = await listFiles(path.join(STANDARDS_DIR, pack))
  if (!files.includes(m[2])) throw new Error(`Not a shipped standard: ${shipped}`)
  for (const file of files) {
    const target = `references/${pack}/${file}`
    if (await statOrNull(target)) continue
    await writeAtomic(target, await fs.readFile(path.join(STANDARDS_DIR, pack, file)))
  }
  return vaultPathOf(shipped)
}
