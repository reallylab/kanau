import { Input } from "@ui-sdk/solid/input"
import { createMemo, createSignal, For, Loading, Match, Show, Switch, useContext } from "solid-js"
import { ActionButton } from "../components/ActionButton"
import { Markdown } from "../components/Markdown"
import { RunnerState, VaultVersion } from "../lib/vault-events"
import type { PracticeSummary, SubjectStatus } from "../lib/vault-types"
import { startRun } from "../server/actions"
import { getToday } from "../server/vault"

const practiceHref = (path: string) => `/practice/${path.replace(/^practice\//, "")}`

export default function Today() {
  const version = useContext(VaultVersion)
  const today = createMemo(() => {
    version()
    return getToday()
  })

  return (
    <Loading fallback={<p class="text-neutral-500">Loading…</p>}>
      <div class="flex flex-col gap-8">
        <section class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-sm text-neutral-500">{today().date}</p>
            <h1 class="text-3xl font-semibold tracking-tight">Today</h1>
          </div>
          <Show when={today().next}>
            {(next) => (
              <div class="text-right">
                <p class="text-sm text-neutral-500">{next().goal ?? next().name}</p>
                <p class="text-2xl font-semibold tabular-nums">
                  {next().daysLeft} days
                  <span class="ml-2 text-sm font-normal text-neutral-500">to {next().date}</span>
                </p>
              </div>
            )}
          </Show>
        </section>

        <Show
          when={today().subjects.length > 0}
          fallback={
            <section class="flex flex-col items-start gap-3 rounded-xl border border-dashed border-neutral-700 p-6">
              <h2 class="text-lg font-semibold">What do you want to study?</h2>
              <p class="text-sm text-neutral-400">
                Add a subject with your goal (an exam like JLPT N3 or HSK 4, or just a level you want to reach). The
                tutor builds a standard for it, assesses you, then teaches.
              </p>
              <a
                href="/profile"
                class="rounded-md bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-900 hover:bg-white"
              >
                Add a subject →
              </a>
            </section>
          }
        >
          <section class="grid gap-4 sm:grid-cols-2">
            <For each={today().subjects}>{(s) => <SubjectCard status={s} open={today().openPractice} />}</For>
          </section>
        </Show>

        <section class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-lg font-semibold">Today's plan</h2>
            <ActionButton onAction={() => startRun("plan")}>
              {today().plan ? "Re-plan today" : "Plan today"}
            </ActionButton>
          </div>
          <Show
            when={today().plan}
            fallback={<p class="text-sm text-neutral-500">No plan yet. Ask the tutor for one.</p>}
          >
            {(plan) => (
              <div class="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
                <Markdown html={plan().html} />
              </div>
            )}
          </Show>
        </section>

        <section class="flex flex-col gap-3">
          <h2 class="text-lg font-semibold">Open practice</h2>
          <Show
            when={today().openPractice.length > 0}
            fallback={<p class="text-sm text-neutral-500">Nothing open.</p>}
          >
            <ul class="divide-y divide-neutral-800 rounded-xl border border-neutral-800 bg-neutral-900">
              <For each={today().openPractice}>
                {(p) => (
                  <li>
                    <a
                      href={practiceHref(p.path)}
                      class="flex items-center justify-between gap-4 px-4 py-3 hover:bg-neutral-800/60"
                    >
                      <span>
                        <span class="font-medium">{p.title}</span>
                        <span class="ml-2 text-xs uppercase text-neutral-500">
                          {p.subject} · {p.kind}
                        </span>
                      </span>
                      <span class="text-sm tabular-nums text-neutral-400">
                        {p.answered}/{p.total} answered · {p.graded} graded
                      </span>
                    </a>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>

        <section class="flex flex-col gap-3">
          <h2 class="text-lg font-semibold">Recent sessions</h2>
          <Show
            when={today().recentSessions.length > 0}
            fallback={<p class="text-sm text-neutral-500">No sessions logged yet.</p>}
          >
            <div class="flex flex-wrap gap-2">
              <For each={today().recentSessions}>
                {(s) => (
                  <a
                    href={`/library/${s.path}`}
                    class="rounded-md border border-neutral-800 bg-neutral-900 px-3 py-1 text-sm hover:bg-neutral-800"
                  >
                    {s.date}
                  </a>
                )}
              </For>
            </div>
          </Show>
        </section>
      </div>
    </Loading>
  )
}

function SubjectCard(props: { status: SubjectStatus; open: PracticeSummary[] }) {
  const runs = useContext(RunnerState)
  const [topic, setTopic] = createSignal("")
  const id = () => props.status.id
  const openAssessment = () => props.open.find((p) => p.subject === id() && p.kind === "assessment")
  const busy = (skill: string) =>
    runs().some((r) => r.skill === skill && r.args.subject === id() && (r.status === "queued" || r.status === "running"))

  return (
    <div class="flex flex-col gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-5">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="font-semibold">{props.status.name}</h3>
          <Show when={props.status.goal}>
            <p class="truncate text-xs text-neutral-500" title={props.status.goal ?? ""}>
              {props.status.goal}
            </p>
          </Show>
        </div>
        <span
          class={[
            "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
            props.status.assessed ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300",
          ]}
        >
          {props.status.assessed ? `Level: ${props.status.level ?? "?"}` : "Not assessed"}
        </span>
      </div>

      <Show when={props.status.daysLeft !== null && props.status.daysLeft >= 0}>
        <p class="text-xs tabular-nums text-neutral-400">
          {props.status.daysLeft} days to {props.status.date}
        </p>
      </Show>

      <Switch>
        <Match when={!props.status.hasStandard}>
          <div class="flex flex-col gap-3">
            <p class="text-sm text-neutral-400">
              First the tutor builds a standard: what your goal requires, the level to reach and a syllabus. Attach
              official sample papers or a syllabus first if you have them.
            </p>
            <ActionButton
              solid
              disabled={busy("standard")}
              onAction={() => startRun("standard", { subject: id() })}
            >
              {busy("standard") ? "Building standard…" : "Build standard"}
            </ActionButton>
          </div>
        </Match>
        <Match when={!props.status.assessed}>
          <div class="flex flex-col gap-3">
            <p class="text-sm text-neutral-400">
              Assessment comes first: a few adaptive rounds measured against your standard.
            </p>
            <Show
              when={openAssessment()}
              fallback={
                <ActionButton solid disabled={busy("assess")} onAction={() => startRun("assess", { subject: id() })}>
                  {busy("assess") ? "Preparing assessment…" : "Start assessment"}
                </ActionButton>
              }
            >
              {(a) => (
                <a
                  href={practiceHref(a().path)}
                  class="self-start rounded-md bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-900 hover:bg-white"
                >
                  Continue assessment ({a().answered}/{a().total}) →
                </a>
              )}
            </Show>
          </div>
        </Match>
        <Match when={props.status.assessed}>
          <div class="flex flex-col gap-2">
            <Input
              aria-label={`${props.status.name} topic (optional)`}
              placeholder="Topic (optional, tutor picks if empty)"
              value={topic()}
              onValueChange={(v) => setTopic(v)}
            />
            <div class="flex gap-2">
              <ActionButton onAction={() => startRun("lesson", { subject: id(), topic: topic() })}>Lesson</ActionButton>
              <ActionButton solid onAction={() => startRun("practice", { subject: id(), topic: topic() })}>
                Practice
              </ActionButton>
            </div>
          </div>
        </Match>
      </Switch>

      <Show when={props.status.hasStandard}>
        <a
          href={`/library/${props.status.standard}`}
          class="text-xs text-neutral-500 underline hover:text-neutral-200"
        >
          Standard
        </a>
      </Show>
    </div>
  )
}
