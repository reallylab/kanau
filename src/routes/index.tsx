import { Input } from "@ui-sdk/solid/input"
import { createMemo, createSignal, For, Loading, Show, useContext } from "solid-js"
import { ActionButton } from "../components/ActionButton"
import { Markdown } from "../components/Markdown"
import { RunnerState, VaultVersion } from "../lib/vault-events"
import type { PracticeSummary, Subject, SubjectStatus } from "../lib/vault-types"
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
          <div class="text-right">
            <p class="text-sm capitalize text-neutral-500">{today().exam.label}</p>
            <Show
              when={today().exam.daysLeft !== null}
              fallback={
                <a href="/profile" class="text-neutral-400 hover:text-neutral-100">
                  Set exam date →
                </a>
              }
            >
              <p class="text-2xl font-semibold tabular-nums">
                {today().exam.daysLeft} days
                <span class="ml-2 text-sm font-normal text-neutral-500">to {today().exam.date}</span>
              </p>
            </Show>
          </div>
        </section>

        <section class="grid gap-4 sm:grid-cols-2">
          <SubjectCard subject="english" status={today().english} open={today().openPractice} />
          <SubjectCard subject="japanese" status={today().japanese} open={today().openPractice} />
        </section>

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

function SubjectCard(props: { subject: Subject; status: SubjectStatus; open: PracticeSummary[] }) {
  const runs = useContext(RunnerState)
  const [topic, setTopic] = createSignal("")
  const name = () => (props.subject === "english" ? "English" : "Japanese")
  const openAssessment = () => props.open.find((p) => p.subject === props.subject && p.kind === "assessment")
  const assessing = () =>
    runs().some(
      (r) => r.skill === "assess" && r.args.subject === props.subject && (r.status === "queued" || r.status === "running"),
    )

  return (
    <div class="flex flex-col gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-5">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">{name()}</h3>
        <span
          class={[
            "rounded-full px-2 py-0.5 text-xs font-medium",
            props.status.assessed ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300",
          ]}
        >
          {props.status.assessed ? `Level: ${props.status.level ?? "?"}` : "Not assessed"}
        </span>
      </div>

      <Show
        when={props.status.assessed}
        fallback={
          <div class="flex flex-col gap-3">
            <p class="text-sm text-neutral-400">
              Assessment comes first: a few adaptive rounds measured against the MEXT standard.
            </p>
            <Show
              when={openAssessment()}
              fallback={
                <ActionButton
                  solid
                  disabled={assessing()}
                  onAction={() => startRun("assess", { subject: props.subject })}
                >
                  {assessing() ? "Preparing assessment…" : "Start assessment"}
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
        }
      >
        <div class="flex flex-col gap-2">
          <Input
            aria-label={`${name()} topic (optional)`}
            placeholder="Topic (optional, tutor picks if empty)"
            value={topic()}
            onValueChange={(v) => setTopic(v)}
          />
          <div class="flex gap-2">
            <ActionButton onAction={() => startRun("lesson", { subject: props.subject, topic: topic() })}>
              Lesson
            </ActionButton>
            <ActionButton solid onAction={() => startRun("practice", { subject: props.subject, topic: topic() })}>
              Practice
            </ActionButton>
          </div>
        </div>
      </Show>

      <Show
        when={props.status.hasStandard}
        fallback={<p class="text-xs text-neutral-600">MEXT standard not built yet</p>}
      >
        <a
          href={`/library/references/mext/standard-${props.subject}.md`}
          class="text-xs text-neutral-500 underline hover:text-neutral-200"
        >
          MEXT Research Student standard
        </a>
      </Show>
    </div>
  )
}
