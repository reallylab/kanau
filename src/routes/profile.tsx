import { Input } from "@ui-sdk/solid/input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/solid/radio"
import { createMemo, createSignal, For, Loading, Show, useContext } from "solid-js"
import { ActionButton } from "../components/ActionButton"
import { SyncSettingsPanel } from "../components/Sync"
import { VaultVersion } from "../lib/vault-events"
import type { SubjectConfig } from "../lib/vault-types"
import { getProfile, saveSubject } from "../server/actions"

/** Radio value for "the tutor builds a new standard at the default path". */
const NEW_STANDARD = ""

export default function Profile() {
  const version = useContext(VaultVersion)
  const profile = createMemo(() => {
    version()
    return getProfile()
  })

  return (
    <div class="flex flex-col gap-6">
      <header class="flex flex-col gap-1">
        <h1 class="text-heading-32">Profile</h1>
        <p class="text-copy-14 text-gray-900">
          What you are studying and why. Levels and weak areas are set by the tutor after assessment.
        </p>
      </header>
      <Loading fallback={<p class="text-gray-900">Loading…</p>}>
        <section class="flex flex-col gap-3">
          <h2 class="text-heading-20">Subjects</h2>
          <Show
            when={profile().subjects.length > 0}
            fallback={<p class="text-copy-14 text-gray-900">No subjects yet. Add your first one below.</p>}
          >
            <For each={profile().subjects}>
              {(s) => <SubjectEditor subject={s} standards={profile().standards} shipped={profile().shipped} />}
            </For>
          </Show>
        </section>
        <section class="flex flex-col gap-3">
          <h2 class="text-heading-20">Add a subject</h2>
          <SubjectEditor standards={profile().standards} shipped={profile().shipped} />
        </section>
      </Loading>
      <SyncSettingsPanel />
      <a href="/library/profile.md" class="text-copy-14 text-gray-900 hover:text-gray-1000">
        View full profile →
      </a>
    </div>
  )
}

/** Edits an existing subject when `subject` is given, otherwise adds a new one. */
function SubjectEditor(props: { subject?: SubjectConfig; standards: string[]; shipped: string[] }) {
  const editing = () => props.subject !== undefined
  const [name, setName] = createSignal(() => props.subject?.name ?? "")
  const [goal, setGoal] = createSignal(() => props.subject?.goal ?? "")
  const [date, setDate] = createSignal(() => props.subject?.date ?? "")
  const [standard, setStandard] = createSignal(() => props.subject?.standard ?? NEW_STANDARD)
  const [saved, setSaved] = createSignal(false)
  const dirty = () => setSaved(false)
  // An edited subject may point at a standard that does not exist yet (the tutor builds it later).
  const options = () => {
    const current = props.subject?.standard
    return current && !props.standards.includes(current) ? [current, ...props.standards] : props.standards
  }

  async function save() {
    // Server function arguments must be plain JSON: omit `id` (rather than sending undefined) when adding.
    const form = { name: name(), goal: goal(), date: date(), standard: standard() }
    await saveSubject(props.subject ? { ...form, id: props.subject.id } : form)
    setSaved(true)
    if (!editing()) {
      setName("")
      setGoal("")
      setDate("")
      setStandard(NEW_STANDARD)
    }
  }

  return (
    <div class="flex flex-col gap-4 material-medium p-5">
      <Show when={props.subject}>
        {(s) => (
          <div class="flex items-center justify-between gap-3 text-label-12 text-gray-900">
            <code>{s().id}</code>
            <span>{s().assessed ? `Assessed · level ${s().level ?? "?"}` : "Not assessed yet"}</span>
          </div>
        )}
      </Show>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="flex flex-col gap-2">
          <span class="text-label-14 font-medium">Name</span>
          <Input
            value={name()}
            onValueChange={(v) => {
              setName(v)
              dirty()
            }}
            placeholder="e.g. Chinese, Japanese, English"
          />
        </label>
        <label class="flex flex-col gap-2">
          <span class="text-label-14 font-medium">
            Target date <span class="font-normal text-gray-900">(optional)</span>
          </span>
          <Input
            value={date()}
            onValueChange={(v) => {
              setDate(v)
              dirty()
            }}
            placeholder="YYYY-MM-DD or YYYY-MM"
          />
        </label>
      </div>
      <label class="flex flex-col gap-2">
        <span class="text-label-14 font-medium">
          Goal <span class="font-normal text-gray-900">(what you want to reach)</span>
        </span>
        <Input
          value={goal()}
          onValueChange={(v) => {
            setGoal(v)
            dirty()
          }}
          placeholder="e.g. Pass HSK 4 · JLPT N3 · Hold a 10-minute conversation · MEXT Research Student, science track"
        />
      </label>
      <div class="flex flex-col gap-2">
        <span class="text-label-14 font-medium">Standard</span>
        <RadioGroup
          aria-label="Standard"
          value={standard()}
          onValueChange={(v) => {
            setStandard(v ?? NEW_STANDARD)
            dirty()
          }}
          class="flex flex-col gap-1"
        >
          <Show when={!editing()}>
            <label data-slot="label" class="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-gray-alpha-100">
              <Radio value={NEW_STANDARD}>
                <RadioIndicator />
              </Radio>
              <span class="text-copy-14">Have the tutor build a new one from my goal</span>
            </label>
          </Show>
          <For each={options()}>
            {(path) => (
              <label data-slot="label" class="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-gray-alpha-100">
                <Radio value={path}>
                  <RadioIndicator />
                </Radio>
                <code class="text-label-12 text-gray-1000">{path}</code>
              </label>
            )}
          </For>
          <For each={props.shipped}>
            {(path) => (
              <label data-slot="label" class="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-gray-alpha-100">
                <Radio value={path}>
                  <RadioIndicator />
                </Radio>
                <code class="text-label-12 text-gray-1000">{path.replace(/^standards\//, "")}</code>
                <span class="text-label-12 text-gray-900">ships with Kanau, copied into your study folder</span>
              </label>
            )}
          </For>
        </RadioGroup>
      </div>
      <div class="flex items-center gap-3">
        <ActionButton variant="default" disabled={!name().trim()} onAction={save}>
          {editing() ? "Save" : "Add subject"}
        </ActionButton>
        <Show when={saved()}>
          <span class="text-copy-14 text-green-900">Saved</span>
        </Show>
      </div>
    </div>
  )
}
