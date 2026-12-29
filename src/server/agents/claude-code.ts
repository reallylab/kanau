// Claude Code: `claude -p` with stream-json output. Uses the user's existing login, no API keys.
import { ROOT_DIR } from "../fs.ts"
import type { AgentAdapter, AgentEvent } from "./types.ts"

const TOOLS = ["Read", "Write", "Edit", "Glob", "Grep", "Agent", "TodoWrite"]

function describeTool(name: string, input: Record<string, unknown>): string {
  const detail = input.file_path ?? input.pattern ?? input.description ?? input.path ?? ""
  const short = String(detail).replace(`${ROOT_DIR}/`, "")
  return short ? `${name} ${short}` : name
}

export const claudeCode: AgentAdapter = {
  id: "claude-code",
  label: "Claude Code",
  command: () => ({
    bin: process.env.CLAUDE_BIN ?? "claude",
    args: [
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      "--permission-mode",
      "acceptEdits",
      "--allowedTools",
      TOOLS.join(","),
    ],
  }),
  parseLine(line) {
    let msg: any
    try {
      msg = JSON.parse(line)
    } catch {
      return []
    }
    const events: AgentEvent[] = []
    if (msg.type === "assistant" && Array.isArray(msg.message?.content)) {
      for (const block of msg.message.content) {
        if (block.type === "tool_use") events.push({ type: "step", text: describeTool(block.name, block.input ?? {}) })
        else if (block.type === "text" && block.text?.trim()) events.push({ type: "text", text: block.text.trim() })
      }
    } else if (msg.type === "result") {
      const text = String(msg.result ?? "")
      const failed = msg.is_error || msg.subtype !== "success"
      events.push({ type: "result", text, error: failed ? text || msg.subtype || "Run failed" : undefined })
    }
    return events
  },
}
