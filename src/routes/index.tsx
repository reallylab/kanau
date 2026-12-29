import { Input } from "@ui-sdk/solid/input"
import { createMemo, createSignal, For, Loading, Match, Show, Switch, useContext } from "solid-js"
import { ActionButton } from "../components/ActionButton"
import { Badge, LinkButton } from "../components/ui"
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
    <Loading fallback={<p class="text-gray-900">Loading…</p>}>
      <div class="flex flex-col gap-8">
        <section class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-copy-14 text-gray-900">{today().date}</p>
            <h1 class="text-heading-32">Today</h1>
          </div>
          <Show when={today().next}>
            {(next) => (
              <div class="text-right">
                <p class="text-copy-14 text-gray-900">{next().goal ?? next().name}</p>
                <p class="text-heading-24 tabular-nums">
                  {next().daysLeft} days
                  <span class="ml-2 text-copy-14 font-normal text-gray-900">to {next().date}</span>
                </p>
              </div>
            )}
          </Show>
        </section>

        <Show
          when={today().subjects.length > 0}
          fallback={
            <section class="flex flex-col items-start gap-3 rounded-xl border border-dashed border-gray-alpha-500 p-6">
              <h2 class="text-heading-20">What do you want to study?</h2>
              <p class="text-copy-14 text-gray-900">
                Add a subject with your goal (an exam like JLPT N3 or HSK 4, or just a level you want to reach). The
                tutor builds a standard for it, assesses you, then teaches.
              </p>
              <LinkButton href="/profile" variant="default">
                Add a subject →
              </LinkButton>
            </section>
          }
        >
          <section class="grid gap-4 sm:grid-cols-2">
            <For each={today().subjects}>{(s) => <SubjectCard status={s} open={today().openPractice} />}</For>
          </section>
        </Show>

        <section class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-heading-20">Today's plan</h2>
            <ActionButton onAction={() => startRun("plan")}>
              {today().plan ? "Re-plan today" : "Plan today"}
            </ActionButton>
          </div>
          <Show
            when={today().plan}
            fallback={<p class="text-copy-14 text-gray-900">No plan yet. Ask the tutor for one.</p>}
          >
            {(plan) => (
              <div class="material-medium p-6">
                <Markdown html={plan().html} />
              </div>
            )}
          </Show>
        </section>

        <section class="flex flex-col gap-3">
          <h2 class="text-heading-20">Open practice</h2>
          <Show
            when={today().openPractice.length > 0}
            fallback={<p class="text-copy-14 text-gray-900">Nothing open.</p>}
          >
            <ul class="divide-y divide-gray-alpha-400 material-medium">
              <For each={today().openPractice}>
                {(p) => (
                  <li>
                    <a
                      href={practiceHref(p.path)}
                      class="flex items-center justify-between gap-4 px-4 py-3 hover:bg-gray-alpha-100"
                    >
                      <span>
                        <span class="font-medium">{p.title}</span>
                        <span class="ml-2 text-label-12 uppercase text-gray-900">
                          {p.subject} · {p.kind}
                        </span>
                      </span>
                      <span class="text-copy-14 tabular-nums text-gray-900">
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
          <h2 class="text-heading-20">Recent sessions</h2>
          <Show
            when={today().recentSessions.length > 0}
            fallback={<p class="text-copy-14 text-gray-900">No sessions logged yet.</p>}
          >
            <div class="flex flex-wrap gap-2">
              <For each={today().recentSessions}>
                {(s) => (
                  <a
                    href={`/library/${s.path}`}
                    class="rounded-md border border-gray-alpha-400 px-3 py-1 font-mono text-label-13 text-gray-1000 transition-colors hover:bg-gray-alpha-200"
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
  const rounds = () => props.status.gradedRounds.length
  const openAssessment = () => props.open.find((p) => p.subject === id() && p.kind === "assessment")
  const busy = (skill: string) =>
    runs().some((r) => r.skill === skill && r.args.subject === id() && (r.status === "queued" || r.status === "running"))

  return (
    <div class="flex flex-col gap-3 material-medium p-5">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="text-heading-16">{props.status.name}</h3>
          <Show when={props.status.goal}>
            <p class="truncate text-label-12 text-gray-900" title={props.status.goal ?? ""}>
              {props.status.goal}
            </p>
          </Show>
        </div>
        <Badge color={props.status.assessed ? "green" : "amber"}>
          {props.status.assessed ? `Level: ${props.status.level ?? "?"}` : "Not assessed"}
        </Badge>
      </div>

      <Show when={props.status.daysLeft !== null && props.status.daysLeft >= 0}>
        <p class="text-label-12 tabular-nums text-gray-900">
          {props.status.daysLeft} days to {props.status.date}
        </p>
      </Show>

      <Switch>
        <Match when={!props.status.hasStandard}>
          <div class="flex flex-col gap-3">
            <p class="text-copy-14 text-gray-900">
              First the tutor builds a standard: what your goal requires, the level to reach and a syllabus. Attach
              official sample papers or a syllabus first if you have them.
            </p>
            <ActionButton
              variant="default"
              disabled={busy("standard")}
              onAction={() => startRun("standard", { subject: id() })}
            >
              {busy("standard") ? "Building standard…" : "Build standard"}
            </ActionButton>
          </div>
        </Match>
        <Match when={!props.status.assessed}>
          <div class="flex flex-col gap-3">
            <Show
              when={!openAssessment() && rounds() > 0}
              fallback={
                <p class="text-copy-14 text-gray-900">
                  Assessment comes first: a few adaptive rounds measured against your standard.
                </p>
              }
            >
              <div class="flex flex-col gap-1">
                <p class="flex items-center gap-2 text-label-14 font-medium">
                  <Badge color="blue">
                    Round {rounds()} graded
                  </Badge>
                  <a
                    href={`/library/${props.status.gradedRounds[rounds() - 1]}`}
                    class="text-label-13 font-normal text-gray-900 underline hover:text-gray-1000"
                  >
                    See results
                  </a>
                </p>
                <p class="text-copy-14 text-gray-900">
                  Not finished yet. Continue and the tutor reviews your results, then either writes round{" "}
                  {rounds() + 1} or finishes the assessment and sets your level.
                </p>
              </div>
            </Show>
            <Show
              when={openAssessment()}
              fallback={
                <ActionButton variant="default" disabled={busy("assess")} onAction={() => startRun("assess", { subject: id() })}>
                  {busy("assess")
                    ? rounds() > 0
                      ? `Reviewing round ${rounds()}…`
                      : "Preparing assessment…"
                    : rounds() > 0
                      ? "Continue assessment"
                      : "Start assessment"}
                </ActionButton>
              }
            >
              {(a) => (
                <LinkButton href={practiceHref(a().path)} variant="default">
                  Continue assessment ({a().answered}/{a().total}) →
                </LinkButton>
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
              <ActionButton variant="default" onAction={() => startRun("practice", { subject: id(), topic: topic() })}>
                Practice
              </ActionButton>
            </div>
          </div>
        </Match>
      </Switch>

      <Show when={props.status.hasStandard}>
        <a
          href={`/library/${props.status.standard}`}
          class="text-label-12 text-gray-900 underline hover:text-gray-1000"
        >
          Standard
        </a>
      </Show>
    </div>
  )
}
