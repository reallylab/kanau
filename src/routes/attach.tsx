import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from "@ui-sdk/solid/file-input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import { Textarea } from "@ui-sdk/solid/textarea"
import { createMemo, createSignal, For, Loading, Show } from "solid-js"
import { ActionButton } from "../components/ActionButton"
import { getSubjects } from "../server/actions"

async function uploadOne(file: File, subject: string, note: string): Promise<string> {
  const qs = new URLSearchParams({ name: file.name, subject, note })
  const res = await fetch(`/__study/upload?${qs}`, { method: "POST", body: file })
  const body = (await res.json()) as { path?: string; error?: string }
  if (!res.ok || !body.path) throw new Error(body.error ?? `Upload failed (${res.status})`)
  return body.path
}

export default function Attach() {
  const [files, setFiles] = createSignal<File[]>([])
  const [subject, setSubject] = createSignal<string | null>("general")
  const [note, setNote] = createSignal("")
  const [saved, setSaved] = createSignal<string[]>([])
  const subjects = createMemo(() => getSubjects())

  async function upload() {
    const done: string[] = []
    for (const file of files()) done.push(await uploadOne(file, subject() ?? "general", note()))
    setSaved((s) => [...done, ...s])
    setFiles([])
    setNote("")
  }

  return (
    <div class="flex flex-col gap-6">
      <header class="flex flex-col gap-1">
        <h1 class="text-2xl font-semibold tracking-tight">Attach material</h1>
        <p class="text-sm text-neutral-400">
          Photos of notes, textbook pages, PDFs, audio. Saved to <code>study/attachments/</code> with your note so the
          tutor can use them in plans, lessons and practice.
        </p>
      </header>

      <div class="flex flex-col gap-5 rounded-xl border border-neutral-800 bg-neutral-900 p-6">
        <FileInput multiple value={files()} onValueChange={(v) => setFiles(v)}>
          <FileInputDropzone>
            <p>Drag and drop files here</p>
            <p data-slot="hint">Or paste them from your clipboard. Up to 50 MB each.</p>
            <FileInputTrigger>Browse files</FileInputTrigger>
          </FileInputDropzone>
          <FileInputList aria-label="Files">
            <FileInputItem>
              {({ file }) => (
                <>
                  <span>{file.name}</span>
                  <span data-slot="hint">{formatFileSize(file.size)}</span>
                  <FileInputItemRemove>✕</FileInputItemRemove>
                </>
              )}
            </FileInputItem>
          </FileInputList>
        </FileInput>

        <div class="flex flex-col gap-2">
          <span class="text-sm font-medium">Subject</span>
          <Loading fallback={<p class="text-sm text-neutral-500">Loading…</p>}>
            <SegmentedControl
              aria-label="Subject"
              value={subject()}
              onValueChange={(v) => setSubject(v)}
              class="flex-wrap self-start"
            >
              <SegmentedControlIndicator />
              <For each={subjects()}>{(s) => <SegmentedControlItem value={s.id}>{s.name}</SegmentedControlItem>}</For>
              <SegmentedControlItem value="general">General</SegmentedControlItem>
            </SegmentedControl>
          </Loading>
        </div>

        <label class="flex flex-col gap-2">
          <span class="text-sm font-medium">
            Note <span class="font-normal text-neutral-500">(what is this, what should the tutor do with it?)</span>
          </span>
          <Textarea rows={3} value={note()} onValueChange={(v) => setNote(v)} />
        </label>

        <div>
          <ActionButton solid disabled={files().length === 0} onAction={upload}>
            Save {files().length > 1 ? `${files().length} files` : "file"}
          </ActionButton>
        </div>
      </div>

      <Show when={saved().length > 0}>
        <section class="flex flex-col gap-2">
          <h2 class="text-sm font-medium text-neutral-400">Saved</h2>
          <ul class="flex flex-col gap-1 text-sm">
            <For each={saved()}>
              {(p) => (
                <li>
                  <a href={`/library/${p}`} class="text-neutral-300 underline hover:text-neutral-50">
                    {p}
                  </a>
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>

      <a href="/library/attachments" class="text-sm text-neutral-500 hover:text-neutral-200">
        All attachments →
      </a>
    </div>
  )
}
