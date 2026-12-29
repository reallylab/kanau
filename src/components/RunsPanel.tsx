import { createMemo, createSignal, For, Show, useContext } from "solid-js"
import { RunnerState } from "../lib/vault-events"
import type { Run } from "../lib/vault-types"
import { cancelRun } from "../server/actions"
import { ActionButton } from "./ActionButton"
import { Badge, type BadgeColor } from "./ui"

const STATUS_COLOR: Record<Run["status"], BadgeColor> = {
  queued: "gray",
  running: "blue",
  done: "green",
  failed: "red",
  cancelled: "gray",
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
      <aside class="material-menu fixed right-4 bottom-4 z-20 w-96 max-w-[calc(100vw-2rem)]">
        <button
          type="button"
          class="flex h-12 w-full items-center justify-between rounded-xl px-4 text-left text-label-14"
          onClick={() => setOpen((o) => !o)}
        >
          <span class="flex items-center gap-2 font-medium">
            Tutor
            <Show when={active().length > 0} fallback={<span class="font-normal text-gray-900">idle</span>}>
              <Badge color="blue">
                {active().length} {active().length === 1 ? "run" : "runs"} active
              </Badge>
            </Show>
          </span>
          <span class="text-gray-900">{open() ? "▾" : "▴"}</span>
        </button>
        <Show when={open()}>
          <ul class="flex max-h-80 flex-col gap-2 overflow-y-auto border-t border-gray-alpha-400 p-2">
            <For each={[...active(), ...recent()]}>{(run) => <RunRow run={run} />}</For>
          </ul>
        </Show>
      </aside>
    </Show>
  )
}

function RunRow(props: { run: Run }) {
  return (
    <li class="flex flex-col gap-1.5 rounded-md bg-background-200 px-3 py-2.5 text-label-14">
      <div class="flex items-center justify-between gap-2">
        <span class="truncate font-medium">{props.run.label}</span>
        <Badge color={STATUS_COLOR[props.run.status]}>{props.run.status}</Badge>
      </div>
      <Show when={props.run.status === "running"}>
        <p class="truncate text-label-12 text-gray-900">
          {props.run.step} <span class="font-mono text-gray-700">· step {props.run.steps}</span>
        </p>
      </Show>
      <Show when={props.run.error}>
        <p class="line-clamp-3 text-label-12 text-red-900">{props.run.error}</p>
      </Show>
      <div class="flex items-center gap-3 text-label-12">
        <Show when={props.run.status === "queued" || props.run.status === "running"}>
          <ActionButton size="tiny" onAction={() => cancelRun(props.run.id)}>
            Cancel
          </ActionButton>
        </Show>
        <Show when={props.run.transcript}>
          <a href={`/library/${props.run.transcript}`} class="text-gray-900 hover:text-gray-1000">
            Transcript
          </a>
        </Show>
      </div>
    </li>
  )
}
