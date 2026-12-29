import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { createMemo, createSignal, For, Loading, Show, useContext } from "solid-js"
import { BarList, ColumnChart, pct, StatTile, type BarRow, type Column } from "../components/charts"
import { Badge, type BadgeColor } from "../components/ui"
import { VaultVersion } from "../lib/vault-events"
import { CONFIDENCE_LEVELS, type GradedItem } from "../lib/vault-types"
import { getProgress } from "../server/progress"

type Kind = "all" | "practice" | "assessment"

/** correct 1, partial ½, incorrect 0. `uncertain` (verifiers disagreed) is left out of accuracy. */
const SCORE: Record<GradedItem["result"], number | null> = { correct: 1, partial: 0.5, incorrect: 0, uncertain: null }

function accuracy(items: GradedItem[]): { value: number | null; n: number } {
  const scored = items.map((i) => SCORE[i.result]).filter((s): s is number => s !== null)
  return { value: scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null, n: scored.length }
}

const CALIBRATION: { key: string; label: string; color: BadgeColor; hint: string }[] = [
  { key: "calibrated", label: "Calibrated", color: "green", hint: "Confidence matched the result" },
  { key: "confidently-wrong", label: "Confidently wrong", color: "red", hint: "Confidence 70+ and wrong" },
  { key: "lucky-guess", label: "Lucky guess", color: "amber", hint: "Confidence 30 or less and right" },
  { key: "underconfident", label: "Underconfident", color: "blue", hint: "Confidence 50 and right" },
]

export default function ProgressPage() {
  const version = useContext(VaultVersion)
  const data = createMemo(() => {
    version()
    return getProgress()
  })
  const [subject, setSubject] = createSignal("all")
  const [kind, setKind] = createSignal<Kind>("all")

  const items = createMemo(() =>
    data().items.filter(
      (i) => (subject() === "all" || i.subject === subject()) && (kind() === "all" || i.kind === kind()),
    ),
  )
  const overall = createMemo(() => accuracy(items()))
  const confidence = createMemo(() => {
    const withConf = items().filter((i) => i.confidence !== null && SCORE[i.result] !== null)
    if (!withConf.length) return null
    const avg = withConf.reduce((a, i) => a + i.confidence!, 0) / withConf.length / 100
    return { avg, gap: avg - accuracy(withConf).value! }
  })

  const days = createMemo<(Column & { n: number })[]>(() => {
    const byDay = new Map<string, GradedItem[]>()
    for (const i of items()) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i])
    return [...byDay.entries()].slice(-30).map(([date, list]) => {
      const a = accuracy(list)
      return {
        n: list.length,
        key: date,
        label: date.slice(5),
        value: a.value,
        tip: [date, `Accuracy ${a.value === null ? "–" : pct(a.value)}`, `${list.length} graded`],
      }
    })
  })

  const levels = createMemo(() =>
    CONFIDENCE_LEVELS.map((level) => {
      const list = items().filter((i) => i.confidence === level)
      return { level, ...accuracy(list), total: list.length }
    }),
  )
  const calibrationColumns = createMemo<Column[]>(() =>
    levels().map((l) => ({
      key: String(l.level),
      label: String(l.level),
      value: l.n ? l.value : null,
      ref: l.level / 100,
      tip: [
        `Confidence ${l.level}`,
        l.n ? `Right ${pct(l.value!)} of the time` : "No answers yet",
        `${l.total} graded · ideal ${l.level}%`,
      ],
    })),
  )
  const labelCounts = createMemo(() =>
    CALIBRATION.map((c) => ({ ...c, count: items().filter((i) => i.calibration === c.key).length })),
  )

  const topics = createMemo<BarRow[]>(() => {
    const bySlug = new Map<string, GradedItem[]>()
    for (const i of items()) if (i.slug) bySlug.set(i.slug, [...(bySlug.get(i.slug) ?? []), i])
    return [...bySlug.entries()]
      .map(([slug, list]) => ({ slug, ...accuracy(list) }))
      .filter((t) => t.value !== null)
      .sort((a, b) => a.value! - b.value! || b.n - a.n)
      .map((t) => ({ key: t.slug, label: t.slug, value: t.value!, hint: `${t.n} graded` }))
  })

  const mastery = createMemo(() => {
    const ids = subject() === "all" ? data().subjects.map((s) => s.id) : [subject()]
    return ids.flatMap((id) => {
      const name = data().subjects.find((s) => s.id === id)?.name ?? id
      return (data().mastery[id] ?? []).map((t) => ({ ...t, subjectName: name }))
    })
  })

  return (
    <div class="flex flex-col gap-8">
      <header class="flex flex-col gap-1">
        <h1 class="text-heading-32">Progress</h1>
        <p class="text-copy-14 text-gray-900">
          Worked out from your graded answers and syllabus files every time you open this page.
        </p>
      </header>

      <Loading fallback={<p class="text-copy-14 text-gray-900">Loading…</p>}>
        <div class="flex flex-wrap items-center gap-3">
          <SegmentedControl aria-label="Subject" value={subject()} onValueChange={(v) => setSubject(v ?? "all")}>
            <SegmentedControlIndicator />
            <SegmentedControlItem value="all">All subjects</SegmentedControlItem>
            <For each={data().subjects}>{(s) => <SegmentedControlItem value={s.id}>{s.name}</SegmentedControlItem>}</For>
          </SegmentedControl>
          <SegmentedControl
            aria-label="Kind"
            value={kind()}
            onValueChange={(v) => setKind((v as Kind | null) ?? "all")}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="all">All work</SegmentedControlItem>
            <SegmentedControlItem value="practice">Practice</SegmentedControlItem>
            <SegmentedControlItem value="assessment">Assessment</SegmentedControlItem>
          </SegmentedControl>
        </div>

        <Show
          when={items().length > 0}
          fallback={
            <p class="material-base p-6 text-copy-14 text-gray-900">
              No graded answers here yet. Answer some questions and this page fills in.
            </p>
          }
        >
          <section class="grid gap-3 sm:grid-cols-4">
            <StatTile label="Graded answers" value={items().length} hint={`${days().length} study days`} />
            <StatTile
              label="Accuracy"
              value={overall().value === null ? "–" : pct(overall().value!)}
              hint="Partly correct counts half"
            />
            <StatTile
              label="Average confidence"
              value={confidence() ? pct(confidence()!.avg) : "–"}
              hint="Across graded answers"
            />
            <StatTile
              label="Calibration"
              value={
                confidence() === null
                  ? "–"
                  : Math.abs(confidence()!.gap) <= 0.1
                    ? "On target"
                    : `${confidence()!.gap > 0 ? "+" : "−"}${Math.round(Math.abs(confidence()!.gap) * 100)} pts`
              }
              hint={
                confidence() === null
                  ? ""
                  : Math.abs(confidence()!.gap) <= 0.1
                    ? "Confidence within 10 pts of accuracy"
                    : confidence()!.gap > 0
                      ? "Average confidence above accuracy (overconfident)"
                      : "Average confidence below accuracy (underconfident)"
              }
            />
          </section>

          <section class="material-medium flex flex-col gap-4 p-6">
            <div class="flex flex-col gap-1">
              <h2 class="text-heading-20">Accuracy over time</h2>
              <p class="text-copy-14 text-gray-900">
                Share of graded answers you got right, by the day you answered.
                <Show when={kind() !== "practice"}>
                  {" "}
                  Assessment rounds get harder on purpose, so pick Practice to see learning progress.
                </Show>
              </p>
            </div>
            <ColumnChart
              columns={days()}
              ariaLabel="Accuracy by day"
              table={{
                head: ["Date", "Graded", "Accuracy"],
                rows: days().map((d) => [d.key, d.n, d.value === null ? "–" : pct(d.value)]),
              }}
            />
          </section>

          <section class="material-medium flex flex-col gap-4 p-6">
            <div class="flex flex-col gap-1">
              <h2 class="text-heading-20">Confidence calibration</h2>
              <p class="text-copy-14 text-gray-900">
                For each confidence level you picked, how often you were actually right. Well calibrated means the
                bars sit on the dashed line: at 70 you're right about 70% of the time. On 4-option questions a blind
                guess is right about 25% of the time, so low-confidence bars often sit above the line.
              </p>
            </div>
            <ColumnChart
              columns={calibrationColumns()}
              ariaLabel="Accuracy by confidence level"
              refLabel="Ideal"
              table={{
                head: ["Confidence", "Graded", "Right", "Ideal"],
                rows: levels().map((l) => [l.level, l.total, l.n ? pct(l.value!) : "–", `${l.level}%`]),
              }}
            />
            <div class="grid gap-3 sm:grid-cols-4">
              <For each={labelCounts()}>
                {(c) => (
                  <div class="flex flex-col gap-1 rounded-md border border-gray-alpha-400 p-3" title={c.hint}>
                    <Badge color={c.color} class="self-start">
                      {c.label}
                    </Badge>
                    <p class="text-heading-20 tabular-nums">{c.count}</p>
                    <p class="text-label-12 text-gray-900">{c.hint}</p>
                  </div>
                )}
              </For>
            </div>
          </section>

          <Show when={topics().length > 0}>
            <section class="material-medium flex flex-col gap-4 p-6">
              <div class="flex flex-col gap-1">
                <h2 class="text-heading-20">Results by topic</h2>
                <p class="text-copy-14 text-gray-900">Accuracy per topic tag, weakest first.</p>
              </div>
              <BarList
                rows={topics()}
                table={{
                  head: ["Topic", "Graded", "Accuracy"],
                  rows: topics().map((t) => [t.label, t.hint.split(" ")[0], pct(t.value)]),
                }}
              />
            </section>
          </Show>
        </Show>

        <section class="material-medium flex flex-col gap-4 p-6">
          <div class="flex flex-col gap-1">
            <h2 class="text-heading-20">Syllabus mastery</h2>
            <p class="text-copy-14 text-gray-900">
              The tutor's mastery score (0–5) per topic, updated after each graded practice answer.
            </p>
          </div>
          <Show
            when={mastery().length > 0}
            fallback={
              <p class="text-copy-14 text-gray-900">
                No syllabus yet. The tutor writes one when it finishes a subject's assessment.
              </p>
            }
          >
            <BarList
              rows={mastery().map((t) => ({
                key: `${t.subjectName}-${t.slug}`,
                label: t.title,
                value: t.mastery,
                max: 5,
                display: `${t.mastery}/5`,
                hint: t.last ?? "not yet",
              }))}
              table={{
                head: ["Subject", "Area", "Topic", "Mastery", "Last studied"],
                rows: mastery().map((t) => [t.subjectName, t.area, t.title, `${t.mastery}/5`, t.last ?? "–"]),
              }}
            />
          </Show>
        </section>
      </Loading>
    </div>
  )
}
