import type { JSX } from "@solidjs/web"
import { createSignal, For, Show } from "solid-js"

// Small HTML charts in Geist tokens, so they follow the light/dark theme. One series each
// (Geist blue-700, contrast-checked on both surfaces); values are fractions 0..1 shown as %.

const TICKS = [0, 0.25, 0.5, 0.75, 1]
export const pct = (v: number) => `${Math.round(v * 100)}%`

export type Column = {
  key: string
  label: string
  /** 0..1, or null for "no data" (no bar drawn). */
  value: number | null
  /** Tooltip lines. The first is the heading. */
  tip: string[]
  /** Reference value 0..1 for this column (joined into one dashed line). */
  ref?: number
}

/** Column chart with an optional dashed reference line, per-column hover tooltip and a table view. */
export function ColumnChart(props: {
  columns: Column[]
  ariaLabel: string
  refLabel?: string
  table: { head: string[]; rows: (string | number)[][] }
}) {
  const [hover, setHover] = createSignal<number | null>(null)
  const n = () => props.columns.length
  const refPoints = () =>
    props.columns
      .map((c, i) => (c.ref === undefined ? null : `${((i + 0.5) / n()) * 100},${100 - c.ref * 100}`))
      .filter((p): p is string => p !== null)
      .join(" ")
  const lastRef = () => [...props.columns].reverse().find((c) => c.ref !== undefined)?.ref
  const capLabels = () => n() <= 8

  return (
    <figure class="flex flex-col gap-3">
      <div class="flex gap-2" role="img" aria-label={props.ariaLabel}>
        {/* y axis */}
        <div class="relative h-48 w-9 shrink-0 text-right font-mono text-label-12 text-gray-900">
          <For each={TICKS}>
            {(t) => (
              <span class="absolute right-0 -translate-y-1/2" style={{ top: `${100 - t * 100}%` }}>
                {pct(t)}
              </span>
            )}
          </For>
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="relative h-48">
            {/* recessive hairline grid */}
            <For each={TICKS}>
              {(t) => (
                <div class="absolute inset-x-0 border-t border-gray-alpha-300" style={{ top: `${100 - t * 100}%` }} />
              )}
            </For>
            {/* columns */}
            <div class="absolute inset-0 flex">
              <For each={props.columns}>
                {(c, i) => (
                  <div
                    class="relative flex flex-1 cursor-default items-end justify-center outline-none"
                    tabindex="0"
                    aria-label={c.tip.join(", ")}
                    onMouseEnter={() => setHover(i())}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i())}
                    onBlur={() => setHover(null)}
                  >
                    <Show when={hover() === i()}>
                      <div class="absolute inset-0 rounded-md bg-gray-alpha-100" />
                    </Show>
                    <Show when={c.value !== null}>
                      <div
                        class="relative w-[min(24px,60%)] rounded-t-[4px] bg-blue-700"
                        style={{ height: `${Math.max(c.value! * 100, 0.75)}%` }}
                      >
                        <Show when={capLabels()}>
                          <span class="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 font-mono text-label-12 text-gray-1000">
                            {pct(c.value!)}
                          </span>
                        </Show>
                      </div>
                    </Show>
                    <Show when={hover() === i()}>
                      <div class="material-menu pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-56 -translate-x-1/2 px-3 py-2 text-label-12">
                        <p class="font-medium text-gray-1000">{c.tip[0]}</p>
                        <For each={c.tip.slice(1)}>{(line) => <p class="text-gray-900">{line}</p>}</For>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </div>
            {/* reference line: over bars, dashed, secondary text color, named at its end */}
            <Show when={refPoints()}>
              <svg class="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polyline
                  points={refPoints()}
                  fill="none"
                  stroke="var(--color-gray-900)"
                  stroke-width="1.5"
                  stroke-dasharray="6 4"
                  vector-effect="non-scaling-stroke"
                />
              </svg>
              <Show when={props.refLabel && lastRef() !== undefined}>
                <span
                  class="pointer-events-none absolute right-0 -translate-y-full pb-1 text-label-12 text-gray-900"
                  style={{ top: `${100 - lastRef()! * 100}%` }}
                >
                  {props.refLabel}
                </span>
              </Show>
            </Show>
          </div>
          {/* x labels */}
          <div class="flex">
            <For each={props.columns}>
              {(c) => <span class="flex-1 truncate text-center font-mono text-label-12 text-gray-900">{c.label}</span>}
            </For>
          </div>
        </div>
      </div>
      <TableView head={props.table.head} rows={props.table.rows} />
    </figure>
  )
}

export type BarRow = { key: string; label: string; value: number; hint: string; max?: number; display?: string }

/** Horizontal bars (one series), value at the tip, detail in the row hint and tooltip. */
export function BarList(props: { rows: BarRow[]; table: { head: string[]; rows: (string | number)[][] } }) {
  return (
    <figure class="flex flex-col gap-3">
      <ul class="flex flex-col gap-2">
        <For each={props.rows}>
          {(r) => (
            <li class="grid grid-cols-[minmax(0,12rem)_1fr] items-center gap-3" title={`${r.label}: ${r.hint}`}>
              <span class="truncate text-label-13 text-gray-1000">{r.label}</span>
              <div class="flex items-center gap-2">
                <div class="h-3 min-w-0 flex-1">
                  <div
                    class="h-full rounded-r-[4px] bg-blue-700"
                    style={{ width: `${Math.max((r.value / (r.max ?? 1)) * 100, 1)}%` }}
                  />
                </div>
                <span class="w-32 shrink-0 font-mono text-label-12 whitespace-nowrap text-gray-900">
                  <span class="text-gray-1000">{r.display ?? pct(r.value)}</span> · {r.hint}
                </span>
              </div>
            </li>
          )}
        </For>
      </ul>
      <TableView head={props.table.head} rows={props.table.rows} />
    </figure>
  )
}

function TableView(props: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details class="text-label-13">
      <summary class="cursor-pointer text-gray-900 hover:text-gray-1000">Show table</summary>
      <div class="mt-2 overflow-x-auto rounded-md border border-gray-alpha-400">
        <table class="w-full text-left">
          <thead class="bg-background-200 text-gray-900">
            <tr>
              <For each={props.head}>{(h) => <th class="px-3 py-2 font-medium">{h}</th>}</For>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-alpha-400 font-mono">
            <For each={props.rows}>
              {(row) => (
                <tr>
                  <For each={row}>{(cell) => <td class="px-3 py-1.5">{cell}</td>}</For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </details>
  )
}

/** Geist-style stat tile. */
export function StatTile(props: { label: string; value: JSX.Element; hint?: JSX.Element }) {
  return (
    <div class="material-base flex flex-col gap-1 p-4">
      <p class="text-label-13 text-gray-900">{props.label}</p>
      <p class="text-heading-24 tabular-nums">{props.value}</p>
      <Show when={props.hint}>
        <p class="text-label-12 text-gray-900">{props.hint}</p>
      </Show>
    </div>
  )
}
