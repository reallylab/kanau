import { Input } from "@ui-sdk/solid/input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { createMemo, createSignal, Loading, Show } from "solid-js"
import { ActionButton } from "../components/ActionButton"
import { getProfileForm, saveProfile, type ProfileForm } from "../server/actions"

export default function Profile() {
  const form = createMemo(() => getProfileForm())

  return (
    <div class="flex flex-col gap-6">
      <header class="flex flex-col gap-1">
        <h1 class="text-2xl font-semibold tracking-tight">Profile</h1>
        <p class="text-sm text-neutral-400">
          MEXT Research Student · English &amp; Japanese. Levels and weak areas are set by the tutor after assessment.
        </p>
      </header>
      <Loading fallback={<p class="text-neutral-500">Loading…</p>}>
        <ExamForm initial={form()} />
      </Loading>
      <a href="/library/profile.md" class="text-sm text-neutral-500 hover:text-neutral-200">
        View full profile →
      </a>
    </div>
  )
}

function ExamForm(props: { initial: ProfileForm }) {
  const [date, setDate] = createSignal(() => props.initial.examDate)
  const [track, setTrack] = createSignal<ProfileForm["track"]>(() => props.initial.track)
  const [saved, setSaved] = createSignal(false)
  return (
    <div class="flex flex-col gap-5 rounded-xl border border-neutral-800 bg-neutral-900 p-6">
      <label class="flex flex-col gap-2">
        <span class="text-sm font-medium">Exam date</span>
        <Input
          value={date()}
          onValueChange={(v) => {
            setDate(v)
            setSaved(false)
          }}
          placeholder="YYYY-MM-DD (or YYYY-MM if the day is not known yet)"
          class="max-w-xs"
        />
      </label>
      <div class="flex flex-col gap-2">
        <span class="text-sm font-medium">Track</span>
        <SegmentedControl
          aria-label="Track"
          value={track()}
          onValueChange={(v) => {
            setTrack(v as ProfileForm["track"])
            setSaved(false)
          }}
          class="self-start"
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="humanities">Humanities (A · 文科系)</SegmentedControlItem>
          <SegmentedControlItem value="science">Science (B · 理科系)</SegmentedControlItem>
        </SegmentedControl>
        <span class="text-xs text-neutral-500">Decides which past papers are used for mock exams.</span>
      </div>
      <div class="flex items-center gap-3">
        <ActionButton
          solid
          onAction={async () => {
            await saveProfile({ examDate: date(), track: track() })
            setSaved(true)
          }}
        >
          Save
        </ActionButton>
        <Show when={saved()}>
          <span class="text-sm text-emerald-300">Saved</span>
        </Show>
      </div>
    </div>
  )
}
