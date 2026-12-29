// The runner: a FIFO queue of headless Claude Code runs (`claude -p`), one at a time.
// State lives on globalThis so it survives dev-server module reloads.
// Design: docs/design.md §Agent integration
import { spawn, type ChildProcess } from "node:child_process"
import type { Run, Skill } from "../lib/vault-types.ts"
import { ROOT_DIR, appendSessionEvent, localDate, localTimestamp, writeAtomic } from "./fs.ts"
import { getHub } from "./hub.ts"
import { setQuestionStatus } from "./practice.ts"

const TOOLS = ["Read", "Write", "Edit", "Glob", "Grep", "Agent", "TodoWrite"]
const KEEP_FINISHED = 20

type Runner = {
  runs: Run[]
  child: ChildProcess | null
  seq: number
}

const KEY = Symbol.for("kanau.runner")
const g = globalThis as unknown as Record<symbol, Runner | undefined>
const state: Runner = (g[KEY] ??= { runs: [], child: null, seq: 0 })

function broadcast() {
  getHub().emit({ type: "runs", runs: listRuns() })
}

export function listRuns(): Run[] {
  return state.runs.map((r) => ({ ...r, args: { ...r.args } }))
}

function prompt(run: Run): string {
  const args = Object.entries(run.args)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n")
  return [
    `You are the Kanau tutor, started by the Kanau app (the user does not see this conversation).`,
    `Read .claude/skills/${run.skill}/SKILL.md and follow it exactly, together with CLAUDE.md and docs/study-format.md.`,
    `Arguments:\n${args || "- (none)"}`,
    `Today is ${localDate()} (local time ${localTimestamp()}).`,
    `Only read and write files inside study/. All output goes into files; end with a one-line summary of what you wrote.`,
  ].join("\n\n")
}

export function enqueue(skill: Skill, label: string, args: Record<string, string> = {}): Run {
  // A grade for the same question that is already waiting would be a duplicate.
  const dup = state.runs.find(
    (r) =>
      (r.status === "queued" || r.status === "running") &&
      r.skill === skill &&
      JSON.stringify(r.args) === JSON.stringify(args),
  )
  if (dup) return dup
  const run: Run = {
    id: `${Date.now().toString(36)}-${(state.seq++).toString(36)}`,
    skill,
    label,
    args,
    status: "queued",
    queuedAt: localTimestamp(),
    steps: 0,
  }
  state.runs.push(run)
  broadcast()
  void pump()
  return run
}

export function cancel(id: string): boolean {
  const run = state.runs.find((r) => r.id === id)
  if (!run) return false
  if (run.status === "queued") {
    run.status = "cancelled"
    run.endedAt = localTimestamp()
    broadcast()
    return true
  }
  if (run.status === "running" && state.child) {
    run.status = "cancelled"
    state.child.kill("SIGTERM")
    return true
  }
  return false
}

function prune() {
  const finished = state.runs.filter((r) => r.status !== "queued" && r.status !== "running")
  const drop = new Set(finished.slice(0, Math.max(0, finished.length - KEEP_FINISHED)))
  state.runs = state.runs.filter((r) => !drop.has(r))
}

function describeTool(name: string, input: Record<string, unknown>): string {
  const detail = input.file_path ?? input.pattern ?? input.description ?? input.path ?? ""
  const short = String(detail).replace(`${ROOT_DIR}/`, "")
  return short ? `${name} ${short}` : name
}

async function pump(): Promise<void> {
  if (state.child || state.runs.some((r) => r.status === "running")) return
  const run = state.runs.find((r) => r.status === "queued")
  if (!run) return

  run.status = "running"
  run.startedAt = localTimestamp()
  run.step = "Starting Claude Code…"
  broadcast()

  if (run.skill === "grade" && run.args.file && run.args.question) {
    await setQuestionStatus(run.args.file.replace(/^study\//, ""), run.args.question, "grading", "answered").catch(
      () => {},
    )
  }

  const text: string[] = []
  const steps: string[] = []
  let result = ""
  let failed: string | undefined

  await new Promise<void>((resolve) => {
    const child = spawn(
      process.env.CLAUDE_BIN ?? "claude",
      ["-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--allowedTools", TOOLS.join(",")],
      { cwd: ROOT_DIR, env: process.env, stdio: ["pipe", "pipe", "pipe"] },
    )
    state.child = child
    child.stdin.end(prompt(run))

    let buffer = ""
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8")
      let nl
      while ((nl = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (!line) continue
        let msg: any
        try {
          msg = JSON.parse(line)
        } catch {
          continue
        }
        if (msg.type === "assistant" && Array.isArray(msg.message?.content)) {
          for (const block of msg.message.content) {
            if (block.type === "tool_use") {
              const step = describeTool(block.name, block.input ?? {})
              steps.push(step)
              run.step = step
              run.steps = steps.length
              broadcast()
            } else if (block.type === "text" && block.text?.trim()) {
              text.push(block.text.trim())
            }
          }
        } else if (msg.type === "result") {
          result = String(msg.result ?? "")
          if (msg.is_error || msg.subtype !== "success") failed = result || msg.subtype || "Run failed"
        }
      }
    })
    let stderr = ""
    child.stderr.on("data", (c: Buffer) => (stderr = (stderr + c.toString("utf8")).slice(-4000)))
    child.on("error", (err) => {
      failed = `Could not start Claude Code: ${err.message}`
      resolve()
    })
    child.on("close", (code) => {
      if (code !== 0 && !failed && run.status !== "cancelled") failed = stderr.trim() || `claude exited with code ${code}`
      resolve()
    })
  })

  state.child = null
  run.endedAt = localTimestamp()
  // cancel() may have flipped the status while the process ran; TS can't see that.
  if ((run.status as Run["status"]) !== "cancelled") run.status = failed ? "failed" : "done"
  run.error = failed
  run.step = undefined

  // A grade that did not finish puts the question back so it can be retried.
  if (run.skill === "grade" && run.status !== "done" && run.args.file && run.args.question) {
    await setQuestionStatus(run.args.file.replace(/^study\//, ""), run.args.question, "answered", "grading").catch(
      () => {},
    )
  }

  run.transcript = await saveTranscript(run, steps, text, result).catch(() => undefined)
  if (run.status !== "done") {
    await appendSessionEvent(`Tutor run ${run.status}: ${run.label}`, run.error ?? "").catch(() => {})
  }
  prune()
  broadcast()
  void pump()
}

async function saveTranscript(run: Run, steps: string[], text: string[], result: string): Promise<string> {
  const rel = `runs/${run.queuedAt.slice(0, 10)}/${run.startedAt?.slice(11, 19).replace(/:/g, "")}-${run.skill}-${run.id}.md`
  const yamlArgs = Object.entries(run.args)
    .map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`)
    .join("\n")
  const body = [
    "---",
    "kind: run",
    `skill: ${run.skill}`,
    `status: ${run.status}`,
    `created: ${run.startedAt}`,
    `ended: ${run.endedAt}`,
    "author: app",
    "derived: false",
    yamlArgs ? `args:\n${yamlArgs}` : "args: {}",
    "---",
    "",
    `# ${run.label}`,
    "",
    "## Prompt",
    "",
    "```text",
    prompt(run),
    "```",
    "",
    "## Steps",
    "",
    ...(steps.length ? steps.map((s) => `- ${s}`) : ["- (none)"]),
    "",
    "## Tutor messages",
    "",
    ...(text.length ? text : ["(none)"]),
    "",
    "## Result",
    "",
    run.error ? `**${run.status}:** ${run.error}` : result || "(no result text)",
    "",
  ].join("\n")
  await writeAtomic(rel, body)
  return rel
}
