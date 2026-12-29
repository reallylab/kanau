// The contract between the runner and an AI agent CLI (docs/design.md §Agent adapters).
// The runner owns the queue, transcripts and question status. An adapter only knows how to
// start its agent headless and how to read its output stream.

/** What the runner understands from an agent's output, one line at a time. */
export type AgentEvent =
  /** A tool call or step, shown as live progress ("Read study/profile.md"). */
  | { type: "step"; text: string }
  /** Something the agent said, kept in the transcript. */
  | { type: "text"; text: string }
  /** The final result. `error` marks the run as failed. */
  | { type: "result"; text: string; error?: string }

export type AgentAdapter = {
  /** Stable id, selected with KANAU_AGENT (e.g. "claude-code"). */
  id: string
  /** Shown in the UI and in error messages. */
  label: string
  /**
   * The command to spawn with the repo as cwd. The prompt is written to stdin.
   * The agent must be able to read and write files under study/ and to start
   * independent sub-agents for blind verification (CLAUDE.md §1.10).
   */
  command(): { bin: string; args: string[] }
  /** Turn one line of stdout into zero or more events. Unknown lines return []. */
  parseLine(line: string): AgentEvent[]
}
