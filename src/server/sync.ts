// Optional sync: the study folder as its own git repo, pushed to a remote the user chose (CLAUDE.md §1.6).
// Nothing touches the network unless the user set a remote and then clicks Sync, or turned on
// "Sync when the app starts". Settings live in study/.git/config (remote, kanau.syncOnStart).
//
// Conflicts never block a sync:
// - Append-only files (session logs, the review queue) merge with git's union driver (study/.gitattributes).
// - Any other file changed on both sides keeps this machine's version at its path and the other machine's
//   version beside it as `<name>.conflict-<stamp><ext>`. The user resolves it in the app.
import { execFile } from "node:child_process"
import { promises as fs } from "node:fs"
import path from "node:path"
import type { ConflictChoice, SyncConflict, SyncResult, SyncSettings, SyncStatus } from "../lib/vault-types.ts"
import { appendSessionEvent, localTimestamp, resolveStudyPath, STUDY_DIR, walk, writeAtomic } from "./fs.ts"

const GIT_DIR = path.join(STUDY_DIR, ".git")
// ssh/https remotes only. No spaces, no leading "-" (it could be read as a git option).
const REMOTE = /^(git@[\w.-]+:[\w./~-]+|ssh:\/\/[\w.@:~-]+\/[\w./~-]+|https:\/\/[\w.@:-]+\/[\w./~-]+)$/
const EMAIL = /^[^\s@]+@[^\s@]+$/
const STUDY_GITIGNORE = "# Written by Kanau\n.DS_Store\n.*.tmp\n"
const STUDY_GITATTRIBUTES = `# Written by Kanau: append-only files keep both sides' new entries when two machines add to them.
sessions/*.md merge=union
review/queue.md merge=union
`
/** `particles.conflict-20270105-1430.md`, optionally `-2` etc. when several land in the same minute. */
export const CONFLICT = /\.conflict-(\d{8}-\d{4})(?:-\d+)?(\.[^/.]+)?$/

type Run = { code: number; stdout: string; stderr: string }

function gitEnv(init: boolean): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -o BatchMode=yes",
  }
  // Pin git to study/.git so it can never fall back to a parent repo (the code repo).
  if (!init) {
    env.GIT_DIR = GIT_DIR
    env.GIT_WORK_TREE = STUDY_DIR
  }
  return env
}

/** Run git on the study repo only. Prompts are disabled: a run fails instead of waiting for a password. */
function git(args: string[], opts: { init?: boolean; timeout?: number } = {}): Promise<Run> {
  return new Promise((resolve) => {
    execFile(
      "git",
      args,
      { cwd: STUDY_DIR, env: gitEnv(!!opts.init), timeout: opts.timeout ?? 30_000, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const code = err ? (typeof (err as { code?: unknown }).code === "number" ? (err as { code: number }).code : 1) : 0
        resolve({ code, stdout: String(stdout), stderr: String(stderr || (err && !stderr ? err.message : "")) })
      },
    )
  })
}

/** A blob as raw bytes (files may be binary), or null if that stage doesn't exist. */
function gitBlob(spec: string): Promise<Buffer | null> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["show", spec],
      { cwd: STUDY_DIR, env: gitEnv(false), encoding: "buffer", maxBuffer: 64 * 1024 * 1024 },
      (err, stdout) => resolve(err ? null : stdout),
    )
  })
}

async function must(args: string[], what: string, timeout?: number): Promise<string> {
  const r = await git(args, { timeout })
  if (r.code !== 0) {
    const detail = r.stderr.trim().split("\n").slice(-3).join(" ")
    throw new Error(`${what} failed: ${detail || `git exited with ${r.code}`}`)
  }
  return r.stdout.trim()
}

async function hasRepo(): Promise<boolean> {
  try {
    return (await fs.stat(GIT_DIR)).isDirectory()
  } catch {
    return false
  }
}

async function gitInstalled(): Promise<boolean> {
  return (await git(["--version"], { init: true })).code === 0
}

async function remoteUrl(): Promise<string | null> {
  const r = await git(["remote", "get-url", "origin"])
  return r.code === 0 ? r.stdout.trim() || null : null
}

async function branch(): Promise<string> {
  const r = await git(["symbolic-ref", "--short", "HEAD"])
  return r.code === 0 ? r.stdout.trim() : "main"
}

async function syncOnStart(): Promise<boolean> {
  return (await git(["config", "--bool", "kanau.syncOnStart"])).stdout.trim() === "true"
}

/** Write a study-repo file only if it is missing (the user may have edited it). */
async function ensureFile(name: string, content: string): Promise<void> {
  const abs = path.join(STUDY_DIR, name)
  try {
    await fs.access(abs)
  } catch {
    await fs.writeFile(abs, content)
  }
}

// The last error of a sync nobody clicked (sync on start), so the app can show it. Memory only.
let lastError: string | null = null

export async function listConflicts(): Promise<SyncConflict[]> {
  const files = await walk("")
  const all = new Set(files)
  return files
    .filter((f) => CONFLICT.test(f))
    .map((copy) => {
      const m = CONFLICT.exec(copy)!
      const original = copy.slice(0, m.index) + (m[2] ?? "")
      const stamp = m[1]
      return {
        copy,
        original,
        originalExists: all.has(original),
        at: `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)} ${stamp.slice(9, 11)}:${stamp.slice(11, 13)}`,
      }
    })
}

export async function syncStatus(): Promise<SyncStatus> {
  const off = { remote: null, changes: 0, unpushed: 0, lastSync: null, name: null, email: null, syncOnStart: false }
  const conflicts = (await listConflicts()).length
  if (!(await gitInstalled())) return { git: false, repo: false, ...off, conflicts, lastError }
  if (!(await hasRepo())) return { git: true, repo: false, ...off, conflicts, lastError }
  const head = await branch()
  const tracked = (await git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${head}`])).code === 0
  const [remote, porcelain, last, ahead, name, email, onStart] = await Promise.all([
    remoteUrl(),
    git(["status", "--porcelain"]),
    tracked ? git(["log", "-1", "--format=%cI", `origin/${head}`]) : Promise.resolve(null),
    git(["rev-list", "--count", tracked ? `origin/${head}..HEAD` : "HEAD"]),
    git(["config", "user.name"]),
    git(["config", "user.email"]),
    syncOnStart(),
  ])
  return {
    git: true,
    repo: true,
    remote,
    changes: porcelain.code === 0 ? porcelain.stdout.split("\n").filter(Boolean).length : 0,
    unpushed: ahead.code === 0 ? Number(ahead.stdout.trim()) || 0 : 0,
    lastSync: last && last.code === 0 ? last.stdout.trim() || null : null,
    name: name.stdout.trim() || null,
    email: email.stdout.trim() || null,
    syncOnStart: onStart,
    conflicts,
    lastError,
  }
}

/** Turn sync on or change its settings: init study/ as a repo if needed and point `origin` at the URL. */
export async function configureSync(settings: SyncSettings): Promise<SyncStatus> {
  const url = settings.url.trim()
  if (!REMOTE.test(url)) throw new Error("Use an SSH (git@github.com:you/repo.git) or HTTPS repository URL")
  const name = settings.name?.trim() ?? ""
  const email = settings.email?.trim() ?? ""
  if (email && !EMAIL.test(email)) throw new Error("That email doesn't look right")
  if (name.length > 100) throw new Error("Name is too long")
  if (!(await gitInstalled())) throw new Error("Git is not installed on this machine")

  if (!(await hasRepo())) {
    const r = await git(["init", "-b", "main"], { init: true })
    if (r.code !== 0) throw new Error(`Could not create the study repository: ${r.stderr.trim()}`)
  }
  await ensureFile(".gitignore", STUDY_GITIGNORE)
  await ensureFile(".gitattributes", STUDY_GITATTRIBUTES)
  if (await remoteUrl()) await must(["remote", "set-url", "origin", url], "Setting the remote")
  else await must(["remote", "add", "origin", url], "Adding the remote")
  if (name) await must(["config", "user.name", name], "Setting your name")
  if (email) await must(["config", "user.email", email], "Setting your email")
  return syncStatus()
}

export async function setSyncOnStart(on: boolean): Promise<SyncStatus> {
  if (!(await hasRepo())) throw new Error("Sync is not set up")
  await must(["config", "--bool", "kanau.syncOnStart", on ? "true" : "false"], "Saving the setting")
  return syncStatus()
}

/** Turn sync off: forget the remote. The local history in study/.git is kept. */
export async function disableSync(): Promise<SyncStatus> {
  if ((await hasRepo()) && (await remoteUrl())) await must(["remote", "remove", "origin"], "Removing the remote")
  lastError = null
  return syncStatus()
}

let running: Promise<SyncResult> | null = null

/** Commit everything in study/, merge in the remote's changes, then push. One at a time. */
export function syncNow(): Promise<SyncResult> {
  running ??= doSync()
    .then((r) => {
      lastError = null
      return r
    })
    .finally(() => {
      running = null
    })
  return running
}

/** Called once when the server starts: sync if the user turned on "Sync when the app starts". */
export async function syncOnStartup(): Promise<void> {
  try {
    if (!(await hasRepo()) || !(await remoteUrl()) || !(await syncOnStart())) return
    await syncNow()
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err)
  }
}

async function commitAll(message: string): Promise<number> {
  await must(["add", "-A"], "Staging changes")
  const staged = (await must(["status", "--porcelain"], "Reading changes")).split("\n").filter(Boolean).length
  if (staged === 0) return 0
  const r = await git(["commit", "-q", "-m", message])
  if (r.code !== 0) {
    if (/user\.(name|email)|identity/i.test(r.stderr)) {
      throw new Error("Git needs a name and email for commits. Add them in the sync settings.")
    }
    throw new Error(`Commit failed: ${r.stderr.trim().split("\n").slice(-2).join(" ")}`)
  }
  return staged
}

function conflictName(file: string, stamp: string, n: number): string {
  const ext = path.posix.extname(file)
  const base = ext ? file.slice(0, -ext.length) : file
  return `${base}.conflict-${stamp}${n > 1 ? `-${n}` : ""}${ext}`
}

/** Resolve an in-progress merge by keeping both versions of every conflicted file. Returns the copies made. */
async function keepBoth(): Promise<string[]> {
  const unmerged = [...new Set((await must(["diff", "--name-only", "--diff-filter=U", "-z"], "Reading conflicts")).split("\0").filter(Boolean))]
  const d = new Date()
  const stamp = `${localTimestamp(d).slice(0, 10).replace(/-/g, "")}-${localTimestamp(d).slice(11, 16).replace(":", "")}`
  const copies: string[] = []
  for (const file of unmerged) {
    const ours = await gitBlob(`:2:${file}`)
    const theirs = await gitBlob(`:3:${file}`)
    if (ours && theirs) {
      await writeAtomic(file, ours)
      let n = 1
      let copy = conflictName(file, stamp, n)
      while (await fs.stat(await resolveStudyPath(copy)).then(() => true, () => false)) copy = conflictName(file, stamp, ++n)
      await writeAtomic(copy, theirs)
      copies.push(copy)
    } else {
      // Deleted on one side, changed on the other: keep the changed version, so nothing is lost.
      const kept = ours ?? theirs
      if (kept) await writeAtomic(file, kept)
    }
  }
  await must(["add", "-A"], "Staging resolved files")
  await must(["commit", "-q", "--no-edit"], "Finishing the merge")
  return copies
}

async function doSync(): Promise<SyncResult> {
  if (!(await hasRepo()) || !(await remoteUrl())) throw new Error("Sync is not set up. Add a repository URL first.")
  await ensureFile(".gitignore", STUDY_GITIGNORE)
  await ensureFile(".gitattributes", STUDY_GITATTRIBUTES)
  const head = await branch()
  const committed = await commitAll(`chore(study): sync ${localTimestamp()}`)

  await must(["fetch", "origin"], "Fetching from the remote", 120_000)
  let pulled = 0
  let conflicts: string[] = []
  const remoteHead = await git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${head}`])
  if (remoteHead.code === 0) {
    pulled = Number((await git(["rev-list", "--count", `HEAD..origin/${head}`])).stdout.trim()) || 0
    if (pulled > 0) {
      const hasLocal = (await git(["rev-parse", "--verify", "--quiet", "HEAD"])).code === 0
      if (!hasLocal) {
        await must(["reset", "-q", "--hard", `origin/${head}`], "Taking the remote's files")
      } else {
        const r = await git(["merge", "-q", "--no-edit", "--allow-unrelated-histories", `origin/${head}`])
        if (r.code !== 0) {
          const unmerged = (await git(["diff", "--name-only", "--diff-filter=U"])).stdout.trim()
          if (!unmerged) {
            await git(["merge", "--abort"])
            throw new Error(`Merging failed: ${r.stderr.trim().split("\n").slice(-2).join(" ")}`)
          }
          conflicts = await keepBoth()
        }
      }
    }
  }

  if (conflicts.length) {
    await appendSessionEvent(
      `Sync kept both versions of ${conflicts.length} ${conflicts.length === 1 ? "file" : "files"}`,
      conflicts.map((c) => `- ${c}`).join("\n"),
    )
    await commitAll("chore(study): log sync conflicts")
  }
  const hasCommits = (await git(["rev-parse", "--verify", "--quiet", "HEAD"])).code === 0
  if (hasCommits) await must(["push", "-u", "origin", `HEAD:${head}`], "Pushing", 120_000)
  return { committed, pulled, pushed: hasCommits, conflicts: conflicts.length, status: await syncStatus() }
}

/** Resolve one conflict copy as the user chose in the app (CLAUDE.md §1.4 allows this one removal). */
export async function resolveConflict(copy: string, choice: ConflictChoice): Promise<void> {
  const conflict = (await listConflicts()).find((c) => c.copy === copy)
  if (!conflict) throw new Error("That conflict is already resolved")
  const abs = await resolveStudyPath(conflict.copy)
  let note: string
  if (choice === "mine") {
    await fs.unlink(abs)
    note = "kept this machine's version"
  } else if (choice === "theirs") {
    await writeAtomic(conflict.original, await fs.readFile(abs))
    await fs.unlink(abs)
    note = "kept the other machine's version"
  } else {
    const m = CONFLICT.exec(conflict.copy)!
    const kept = `${conflict.copy.slice(0, m.index)}.other-${m[1]}${m[2] ?? ""}`
    await fs.rename(abs, await resolveStudyPath(kept))
    note = `kept both; the other machine's version is now ${kept}`
  }
  await appendSessionEvent(`Sync conflict resolved: ${conflict.original}`, `The user ${note}.`)
}
