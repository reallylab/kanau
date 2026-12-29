// Process-wide event hub. The Vite plugin (config context) and server functions (SSR module
// graph) load this file as separate module instances, so the state lives on globalThis.
import type { HubEvent } from "../lib/vault-types.ts"

type Listener = (event: HubEvent) => void

type Hub = {
  listeners: Set<Listener>
  emit(event: HubEvent): void
  subscribe(fn: Listener): () => void
}

const KEY = Symbol.for("kanau.hub")
const g = globalThis as unknown as Record<symbol, Hub | undefined>

export function getHub(): Hub {
  let hub = g[KEY]
  if (!hub) {
    const listeners = new Set<Listener>()
    hub = {
      listeners,
      emit(event) {
        for (const fn of listeners) fn(event)
      },
      subscribe(fn) {
        listeners.add(fn)
        return () => listeners.delete(fn)
      },
    }
    g[KEY] = hub
  }
  return hub
}
