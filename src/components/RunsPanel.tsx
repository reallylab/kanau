import { Button } from "@ui-sdk/solid/button"
import { createMemo, createSignal, For, Show, useContext } from "solid-js"
import { RunnerState } from "../lib/vault-events"
import type { Run } from "../lib/vault-types"
import { cancelRun } from "../server/actions"

const STATUS_STYLE: Record<Run["status"], string> = {
  queued: "bg-neutral-800 text-neutral-300",
  running: "bg-sky-500/20 text-sky-300",
  done: "bg-emerald-500/20 text-emerald-300",
  failed: "bg-red-500/20 text-red-300",
  cancelled: "bg-neutral-800 text-neutral-500",
}

/** Floating tutor-run queue: what the AI agent is doing right now and what's waiting. */
export function RunsPanel() {
  const runs = useContext(RunnerState)
  const [open, setOpen] = createSignal(true)
  const active = createMemo(() => runs().filter((r) => r.status === "queued" || r.status === "running"))
  const recent = createMemo(() =>
    runs()
      .filter((r) => r.status !== "queued" && r.status !== "running")
      .slice(-4)
      .reverse(),
  )

  return (
    <Show when={runs().length > 0}>
      <aside class="fixed bottom-4 right-4 z-20 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-neutral-800 bg-neutral-900/95 shadow-2xl backdrop-blur">
        <button
          type="button"
          class="flex w-full items-center justify-between px-4 py-3 text-left text-sm"
          onClick={() => setOpen((o) => !o)}
        >
          <span class="font-medium">
            Tutor
            <Show when={active().length > 0} fallback={<span class="ml-2 text-neutral-500">idle</span>}>
              <span class="ml-2 text-sky-300">
                {active().length} {active().length === 1 ? "run" : "runs"} active
              </span>
            </Show>
          </span>
          <span class="text-neutral-500">{open() ? "▾" : "▴"}</span>
        </button>
        <Show when={open()}>
          <ul class="flex max-h-80 flex-col gap-2 overflow-y-auto border-t border-neutral-800 p-3">
            <For each={[...active(), ...recent()]}>{(run) => <RunRow run={run} />}</For>
          </ul>
        </Show>
      </aside>
    </Show>
  )
}

function RunRow(props: { run: Run }) {
  return (
    <li class="flex flex-col gap-1 rounded-lg bg-neutral-950/60 px-3 py-2 text-sm">
      <div class="flex items-center justify-between gap-2">
        <span class="truncate font-medium">{props.run.label}</span>
        <span class={["shrink-0 rounded-full px-2 py-0.5 text-xs", STATUS_STYLE[props.run.status]]}>
          {props.run.status}
        </span>
      </div>
      <Show when={props.run.status === "running"}>
        <p class="truncate text-xs text-neutral-400">
          {props.run.step} <span class="text-neutral-600">· step {props.run.steps}</span>
        </p>
      </Show>
      <Show when={props.run.error}>
        <p class="line-clamp-3 text-xs text-red-300">{props.run.error}</p>
      </Show>
      <div class="flex items-center gap-3 text-xs">
        <Show when={props.run.status === "queued" || props.run.status === "running"}>
          <Button class="h-6! px-2! text-xs!" onClick={() => cancelRun(props.run.id)}>
            Cancel
          </Button>
        </Show>
        <Show when={props.run.transcript}>
          <a href={`/library/${props.run.transcript}`} class="text-neutral-400 hover:text-neutral-100">
            Transcript
          </a>
        </Show>
      </div>
    </li>
  )
}
