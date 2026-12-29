// Optional sync: the study folder as its own git repo, pushed to a remote the user chose (CLAUDE.md §1.6).
// Nothing happens unless the user sets a remote, and nothing touches the network except "Sync now".
// The remote URL lives in study/.git/config; no other state is kept.
import { execFile } from "node:child_process"
import { promises as fs } from "node:fs"
import path from "node:path"
import type { SyncResult, SyncSettings, SyncStatus } from "../lib/vault-types.ts"
import { localTimestamp, STUDY_DIR } from "./fs.ts"

const GIT_DIR = path.join(STUDY_DIR, ".git")
// ssh/https remotes only. No spaces, no leading "-" (it could be read as a git option).
const REMOTE = /^(git@[\w.-]+:[\w./~-]+|ssh:\/\/[\w.@:~-]+\/[\w./~-]+|https:\/\/[\w.@:-]+\/[\w./~-]+)$/
const EMAIL = /^[^\s@]+@[^\s@]+$/
const STUDY_GITIGNORE = "# Written by Kanau\n.DS_Store\n.*.tmp\n"

type Run = { code: number; stdout: string; stderr: string }

/**
 * Run git on the study repo only. GIT_DIR/GIT_WORK_TREE pin it to study/.git, so git can never fall back to a
 * parent repo (the code repo). Prompts are disabled: a run fails instead of waiting for a password.
 */
function git(args: string[], opts: { init?: boolean; timeout?: number } = {}): Promise<Run> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -o BatchMode=yes",
  }
  if (!opts.init) {
    env.GIT_DIR = GIT_DIR
    env.GIT_WORK_TREE = STUDY_DIR
  }
  return new Promise((resolve) => {
    execFile(
      "git",
      args,
      { cwd: STUDY_DIR, env, timeout: opts.timeout ?? 30_000, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const code = err ? (typeof (err as { code?: unknown }).code === "number" ? (err as { code: number }).code : 1) : 0
        resolve({ code, stdout: String(stdout), stderr: String(stderr || (err && !stderr ? err.message : "")) })
      },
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

export async function syncStatus(): Promise<SyncStatus> {
  const off = { remote: null, changes: 0, unpushed: 0, lastSync: null, name: null, email: null }
  if (!(await gitInstalled())) return { git: false, repo: false, ...off }
  if (!(await hasRepo())) return { git: true, repo: false, ...off }
  const head = await branch()
  const tracked = (await git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${head}`])).code === 0
  const [remote, porcelain, last, ahead, name, email] = await Promise.all([
    remoteUrl(),
    git(["status", "--porcelain"]),
    tracked ? git(["log", "-1", "--format=%cI", `origin/${head}`]) : Promise.resolve(null),
    git(["rev-list", "--count", tracked ? `origin/${head}..HEAD` : "HEAD"]),
    git(["config", "user.name"]),
    git(["config", "user.email"]),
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
  const ignore = path.join(STUDY_DIR, ".gitignore")
  try {
    await fs.access(ignore)
  } catch {
    await fs.writeFile(ignore, STUDY_GITIGNORE)
  }
  if (await remoteUrl()) await must(["remote", "set-url", "origin", url], "Setting the remote")
  else await must(["remote", "add", "origin", url], "Adding the remote")
  if (name) await must(["config", "user.name", name], "Setting your name")
  if (email) await must(["config", "user.email", email], "Setting your email")
  return syncStatus()
}

/** Turn sync off: forget the remote. The local history in study/.git is kept. */
export async function disableSync(): Promise<SyncStatus> {
  if ((await hasRepo()) && (await remoteUrl())) await must(["remote", "remove", "origin"], "Removing the remote")
  return syncStatus()
}

let running: Promise<SyncResult> | null = null

/** Commit everything in study/, bring in changes from the remote (rebase), then push. One at a time. */
export function syncNow(): Promise<SyncResult> {
  running ??= doSync().finally(() => {
    running = null
  })
  return running
}

async function doSync(): Promise<SyncResult> {
  if (!(await hasRepo()) || !(await remoteUrl())) throw new Error("Sync is not set up. Add a repository URL first.")
  const head = await branch()

  await must(["add", "-A"], "Staging changes")
  const staged = (await must(["status", "--porcelain"], "Reading changes")).split("\n").filter(Boolean).length
  if (staged > 0) {
    const r = await git(["commit", "-q", "-m", `chore(study): sync ${localTimestamp()}`])
    if (r.code !== 0) {
      if (/user\.(name|email)|identity/i.test(r.stderr)) {
        throw new Error("Git needs a name and email for commits. Add them in the sync settings.")
      }
      throw new Error(`Commit failed: ${r.stderr.trim().split("\n").slice(-2).join(" ")}`)
    }
  }

  await must(["fetch", "origin"], "Fetching from the remote", 120_000)
  let pulled = 0
  const remoteHead = await git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${head}`])
  if (remoteHead.code === 0) {
    const behind = await git(["rev-list", "--count", `HEAD..origin/${head}`])
    pulled = Number(behind.stdout.trim()) || 0
    if (pulled > 0) {
      const hasLocal = (await git(["rev-parse", "--verify", "--quiet", "HEAD"])).code === 0
      const r = hasLocal
        ? await git(["rebase", `origin/${head}`])
        : await git(["reset", "--hard", `origin/${head}`])
      if (r.code !== 0) {
        await git(["rebase", "--abort"])
        throw new Error(
          "The remote and this machine changed the same study file, so sync stopped. Nothing was lost: your changes are committed locally.",
        )
      }
    }
  }

  const hasCommits = (await git(["rev-parse", "--verify", "--quiet", "HEAD"])).code === 0
  if (hasCommits) await must(["push", "-u", "origin", `HEAD:${head}`], "Pushing", 120_000)
  return { committed: staged, pulled, pushed: hasCommits, status: await syncStatus() }
}
