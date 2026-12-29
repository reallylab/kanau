import type { RouteProps } from "@solidjs/router"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/solid/radio"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { Textarea } from "@ui-sdk/solid/textarea"
import { createMemo, createSignal, For, Loading, Match, Show, Switch, useContext } from "solid-js"
import { ActionButton } from "../../components/ActionButton"
import { Markdown } from "../../components/Markdown"
import { RunnerState, VaultVersion } from "../../lib/vault-events"
import { CONFIDENCE_LEVELS, type Question } from "../../lib/vault-types"
import { getPractice, retryGrade, submitAnswer } from "../../server/actions"

const CONFIDENCE_HINT: Record<number, string> = {
  0: "No idea",
  30: "Guessing",
  50: "Unsure",
  70: "Fairly sure",
  90: "Sure",
  100: "Certain",
}

export default function PracticePage(props: RouteProps<"/practice/*path">) {
  const version = useContext(VaultVersion)
  const rel = () => `practice/${decodeURIComponent(props.params.path ?? "")}`
  const set = createMemo(() => {
    version()
    return getPractice(rel())
  })

  return (
    <Loading fallback={<p class="text-neutral-500">Loading…</p>}>
      <Show
        when={set()}
        fallback={
          <p class="text-neutral-500">
            No practice set at <code>study/{rel()}</code>.
          </p>
        }
      >
        {(s) => (
          <div class="flex flex-col gap-6">
            <header class="flex flex-col gap-2">
              <p class="text-xs uppercase tracking-wide text-neutral-500">
                {String(s().frontmatter.subject ?? "")} · {String(s().frontmatter.kind ?? "practice")} ·{" "}
                {s().questions.filter((q) => q.status === "graded").length}/{s().questions.length} graded
              </p>
              <h1 class="text-2xl font-semibold tracking-tight">{s().title}</h1>
              <a href={`/library/${s().path}`} class="text-xs text-neutral-500 hover:text-neutral-200">
                View file
              </a>
            </header>
            <Show when={s().introHtml.trim()}>
              <Markdown html={s().introHtml} />
            </Show>
            <For each={s().questions} keyed={(q) => q.id}>
              {(q) => <QuestionCard path={s().path} question={q()} />}
            </For>
            <Show when={s().summaryHtml}>
              {(html) => (
                <div class="rounded-xl border border-neutral-800 bg-neutral-900 p-6">
                  <Markdown html={html()} />
                </div>
              )}
            </Show>
          </div>
        )}
      </Show>
    </Loading>
  )
}

function QuestionCard(props: { path: string; question: Question }) {
  return (
    <section
      id={props.question.id}
      class="flex flex-col gap-4 rounded-xl border border-neutral-800 bg-neutral-900 p-5 sm:p-6"
    >
      <div class="flex items-center justify-between">
        <h2 class="font-semibold">{props.question.label}</h2>
        <StatusBadge status={props.question.status} />
      </div>
      <Markdown html={props.question.promptHtml} />
      <Switch>
        <Match when={props.question.status === "open"}>
          <AnswerForm path={props.path} question={props.question} />
        </Match>
        <Match when={props.question.answer}>
          {(answer) => (
            <div class="flex flex-col gap-4">
              <AnswerView
                response={answer().response}
                confidence={answer().confidence}
                justification={answer().justification}
                options={props.question.options}
              />
              <Show when={props.question.status !== "graded"}>
                <GradingState path={props.path} question={props.question} />
              </Show>
              <Show when={props.question.feedbackHtml}>
                {(html) => (
                  <div class="rounded-lg border border-neutral-700 bg-neutral-950 p-4">
                    <p class="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-500">Feedback</p>
                    <Markdown html={html()} />
                  </div>
                )}
              </Show>
              <Show when={props.question.verificationHtml}>
                {(html) => (
                  <details class="rounded-lg border border-neutral-800 px-4 py-3">
                    <summary class="cursor-pointer text-sm text-neutral-400">
                      Independent verification
                    </summary>
                    <div class="pt-3">
                      <Markdown html={html()} />
                    </div>
                  </details>
                )}
              </Show>
            </div>
          )}
        </Match>
      </Switch>
    </section>
  )
}

function StatusBadge(props: { status: Question["status"] }) {
  const style = () =>
    ({
      open: "bg-neutral-800 text-neutral-300",
      answered: "bg-sky-500/20 text-sky-300",
      grading: "bg-amber-500/20 text-amber-300",
      graded: "bg-emerald-500/20 text-emerald-300",
    })[props.status]
  return <span class={["rounded-full px-2 py-0.5 text-xs font-medium", style()]}>{props.status}</span>
}

function AnswerForm(props: { path: string; question: Question }) {
  const [response, setResponse] = createSignal("")
  const [confidence, setConfidence] = createSignal<string | null>(null)
  const [justification, setJustification] = createSignal("")
  const ready = () => response().trim() !== "" && confidence() !== null

  return (
    <div class="flex flex-col gap-5 border-t border-neutral-800 pt-5">
      <Show
        when={props.question.type === "choice" && props.question.options.length > 0}
        fallback={
          <label class="flex flex-col gap-2">
            <span class="text-sm font-medium">Your answer</span>
            <Textarea
              rows={props.question.type === "long" ? 8 : 2}
              value={response()}
              onValueChange={(v) => setResponse(v)}
              placeholder={props.question.type === "long" ? "Write your answer…" : "Your answer"}
            />
          </label>
        }
      >
        <div class="flex flex-col gap-2">
          <span class="text-sm font-medium">Your answer</span>
          <RadioGroup
            aria-label={`${props.question.label} answer`}
            value={response() || null}
            onValueChange={(v) => setResponse(v ?? "")}
            class="flex flex-col gap-2"
          >
            <For each={props.question.options}>
              {(opt) => (
                <label data-slot="label" class="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-neutral-800/60">
                  <Radio value={`(${opt.key})`}>
                    <RadioIndicator />
                  </Radio>
                  <span class="text-neutral-400">({opt.key})</span>
                  <span innerHTML={opt.html} />
                </label>
              )}
            </For>
          </RadioGroup>
        </div>
      </Show>

      <div class="flex flex-col gap-2">
        <span class="text-sm font-medium">
          Confidence <span class="font-normal text-neutral-500">(required)</span>
        </span>
        <SegmentedControl
          aria-label="Confidence"
          value={confidence()}
          onValueChange={(v) => setConfidence(v)}
          class="self-start"
        >
          <SegmentedControlIndicator />
          <For each={CONFIDENCE_LEVELS}>
            {(level) => <SegmentedControlItem value={String(level)}>{level}</SegmentedControlItem>}
          </For>
        </SegmentedControl>
        <span class="text-xs text-neutral-500">
          {confidence() === null ? "How sure are you?" : CONFIDENCE_HINT[Number(confidence())]}
        </span>
      </div>

      <label class="flex flex-col gap-2">
        <span class="text-sm font-medium">
          Justification <span class="font-normal text-neutral-500">(optional)</span>
        </span>
        <Textarea
          rows={3}
          value={justification()}
          onValueChange={(v) => setJustification(v)}
          placeholder="Why do you think so?"
        />
      </label>

      <div>
        <ActionButton
          solid
          disabled={!ready()}
          onAction={() =>
            submitAnswer({
              path: props.path,
              question: props.question.id,
              response: response(),
              confidence: Number(confidence()),
              justification: justification(),
            })
          }
        >
          Submit answer
        </ActionButton>
      </div>
    </div>
  )
}

function AnswerView(props: {
  response: string
  confidence: number | null
  justification: string
  options: Question["options"]
}) {
  const optionHtml = () => {
    const key = /^\(([a-z0-9]+)\)$/i.exec(props.response.trim())?.[1]
    return key ? props.options.find((o) => o.key === key)?.html : undefined
  }
  return (
    <dl class="grid gap-3 border-t border-neutral-800 pt-4 text-sm sm:grid-cols-[8rem_1fr]">
      <dt class="text-neutral-500">Your answer</dt>
      <dd class="whitespace-pre-wrap">
        {props.response}
        <Show when={optionHtml()}>{(html) => <span class="ml-2 text-neutral-400" innerHTML={html()} />}</Show>
      </dd>
      <dt class="text-neutral-500">Confidence</dt>
      <dd>
        {props.confidence ?? "—"}
        <Show when={props.confidence !== null}>
          <span class="ml-2 text-neutral-500">{CONFIDENCE_HINT[props.confidence ?? -1]}</span>
        </Show>
      </dd>
      <Show when={props.justification}>
        <dt class="text-neutral-500">Justification</dt>
        <dd class="whitespace-pre-wrap text-neutral-300">{props.justification}</dd>
      </Show>
    </dl>
  )
}

function GradingState(props: { path: string; question: Question }) {
  const runs = useContext(RunnerState)
  const run = () =>
    runs().find(
      (r) =>
        r.skill === "grade" &&
        r.args.file === `study/${props.path}` &&
        r.args.question === props.question.id &&
        (r.status === "queued" || r.status === "running"),
    )
  return (
    <Show
      when={run()}
      fallback={
        <div class="flex items-center gap-3 text-sm text-neutral-400">
          <span>Not being graded right now.</span>
          <ActionButton onAction={() => retryGrade(props.path, props.question.id)}>Grade now</ActionButton>
        </div>
      }
    >
      {(r) => (
        <p class="text-sm text-amber-300">
          {r().status === "queued" ? "Queued for grading…" : `Grading with independent verifiers… ${r().step ?? ""}`}
        </p>
      )}
    </Show>
  )
}
