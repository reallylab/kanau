// Registry of agent adapters. Add a new agent here (see CONTRIBUTING.md §Adding an agent).
import { claudeCode } from "./claude-code.ts"
import type { AgentAdapter } from "./types.ts"

const AGENTS: AgentAdapter[] = [claudeCode]

/** The agent selected with KANAU_AGENT, defaulting to Claude Code. */
export function getAgent(): AgentAdapter {
  const id = process.env.KANAU_AGENT ?? claudeCode.id
  const agent = AGENTS.find((a) => a.id === id)
  if (!agent) throw new Error(`Unknown KANAU_AGENT "${id}". Available: ${AGENTS.map((a) => a.id).join(", ")}`)
  return agent
}
