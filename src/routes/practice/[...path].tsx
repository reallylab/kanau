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
import { Badge, type BadgeColor } from "../../components/ui"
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
    <Loading fallback={<p class="text-gray-900">Loading…</p>}>
      <Show
        when={set()}
        fallback={
          <p class="text-gray-900">
            No practice set at <code>study/{rel()}</code>.
          </p>
        }
      >
        {(s) => (
          <div class="flex flex-col gap-8">
            <header class="flex flex-col gap-2">
              <p class="text-label-12 uppercase text-gray-900">
                {String(s().frontmatter.subject ?? "")} · {String(s().frontmatter.kind ?? "practice")} ·{" "}
                {s().questions.filter((q) => q.status === "graded").length}/{s().questions.length} graded
              </p>
              <h1 class="text-heading-32">{s().title}</h1>
              <a href={`/library/${s().path}`} class="text-label-12 text-gray-900 hover:text-gray-1000">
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
                <div class="material-medium p-6">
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
      class="scroll-mt-20 overflow-hidden rounded-xl border border-gray-alpha-500 bg-gray-100 shadow-[0_2px_2px_rgb(0_0_0/0.16),0_8px_16px_-8px_rgb(0_0_0/0.32)]"
    >
      <div class="flex items-center justify-between border-b border-gray-alpha-400 bg-gray-200 px-5 py-3 sm:px-6">
        <h2 class="text-heading-16">{props.question.label}</h2>
        <StatusBadge status={props.question.status} />
      </div>
      <div class="flex flex-col gap-4 p-5 sm:p-6">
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
                    <div class="rounded-md border border-gray-alpha-400 bg-background-200 p-4">
                      <p class="mb-2 text-label-12 font-medium uppercase text-gray-900">Feedback</p>
                      <Markdown html={html()} />
                    </div>
                  )}
                </Show>
                <Show when={props.question.verificationHtml}>
                  {(html) => (
                    <details class="rounded-md border border-gray-alpha-400 px-4 py-3">
                      <summary class="cursor-pointer text-copy-14 text-gray-900">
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
      </div>
    </section>
  )
}

const STATUS_COLOR: Record<Question["status"], BadgeColor> = {
  open: "gray",
  answered: "blue",
  grading: "amber",
  graded: "green",
}

function StatusBadge(props: { status: Question["status"] }) {
  return <Badge color={STATUS_COLOR[props.status]}>{props.status}</Badge>
}

function AnswerForm(props: { path: string; question: Question }) {
  const [response, setResponse] = createSignal("")
  const [confidence, setConfidence] = createSignal<string | null>(null)
  const [justification, setJustification] = createSignal("")
  const ready = () => response().trim() !== "" && confidence() !== null

  return (
    <div class="flex flex-col gap-5 border-t border-gray-alpha-400 pt-5">
      <Show
        when={props.question.type === "choice" && props.question.options.length > 0}
        fallback={
          <label class="flex flex-col gap-2">
            <span class="text-label-14 font-medium">Your answer</span>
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
          <span class="text-label-14 font-medium">Your answer</span>
          <RadioGroup
            aria-label={`${props.question.label} answer`}
            value={response() || null}
            onValueChange={(v) => setResponse(v ?? "")}
            class="flex flex-col gap-2"
          >
            <For each={props.question.options}>
              {(opt) => (
                <label data-slot="label" class="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-gray-alpha-100">
                  <Radio value={`(${opt.key})`}>
                    <RadioIndicator />
                  </Radio>
                  <span class="text-gray-900">({opt.key})</span>
                  <span innerHTML={opt.html} />
                </label>
              )}
            </For>
          </RadioGroup>
        </div>
      </Show>

      <div class="flex flex-col gap-2">
        <span class="text-label-14 font-medium">
          Confidence <span class="font-normal text-gray-900">(required)</span>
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
        <span class="text-label-12 text-gray-900">
          {confidence() === null ? "How sure are you?" : CONFIDENCE_HINT[Number(confidence())]}
        </span>
      </div>

      <label class="flex flex-col gap-2">
        <span class="text-label-14 font-medium">
          Justification <span class="font-normal text-gray-900">(optional)</span>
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
          variant="default"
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
    <dl class="grid gap-3 border-t border-gray-alpha-400 pt-4 text-copy-14 sm:grid-cols-[8rem_1fr]">
      <dt class="text-gray-900">Your answer</dt>
      <dd class="whitespace-pre-wrap">
        {props.response}
        <Show when={optionHtml()}>{(html) => <span class="ml-2 text-gray-900" innerHTML={html()} />}</Show>
      </dd>
      <dt class="text-gray-900">Confidence</dt>
      <dd>
        {props.confidence ?? "—"}
        <Show when={props.confidence !== null}>
          <span class="ml-2 text-gray-900">{CONFIDENCE_HINT[props.confidence ?? -1]}</span>
        </Show>
      </dd>
      <Show when={props.justification}>
        <dt class="text-gray-900">Justification</dt>
        <dd class="whitespace-pre-wrap text-gray-1000">{props.justification}</dd>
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
        <div class="flex items-center gap-3 text-copy-14 text-gray-900">
          <span>Not being graded right now.</span>
          <ActionButton onAction={() => retryGrade(props.path, props.question.id)}>Grade now</ActionButton>
        </div>
      }
    >
      {(r) => (
        <p class="text-copy-14 text-amber-900">
          {r().status === "queued" ? "Queued for grading…" : `Grading with independent verifiers… ${r().step ?? ""}`}
        </p>
      )}
    </Show>
  )
}
