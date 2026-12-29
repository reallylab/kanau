import { createContext, createSignal, onSettled, type ParentProps } from "solid-js"
import type { HubEvent, Run } from "./vault-types"

/** Bumps whenever anything in study/ changes (app writes or tutor runs). */
export const VaultVersion = createContext<() => number>()

/** Live runner queue: queued, running and recently finished tutor runs. */
export const RunnerState = createContext<() => Run[]>()

export function VaultEvents(props: ParentProps) {
  const [version, setVersion] = createSignal(0)
  const [runs, setRuns] = createSignal<Run[]>([])

  onSettled(() => {
    const source = new EventSource("/__study/events")
    const bump = () => setVersion((v) => v + 1)
    source.onmessage = (e) => {
      const event = JSON.parse(e.data) as HubEvent
      if (event.type === "files") bump()
      else if (event.type === "runs") setRuns(event.runs)
    }
    // After a dropped connection we may have missed changes: refetch on reconnect.
    let dropped = false
    source.onerror = () => (dropped = true)
    source.onopen = () => {
      if (dropped) bump()
      dropped = false
    }
    return () => source.close()
  })

  return (
    <VaultVersion value={version}>
      <RunnerState value={runs}>{props.children}</RunnerState>
    </VaultVersion>
  )
}
