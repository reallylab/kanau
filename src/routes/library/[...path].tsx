import type { RouteProps } from "@solidjs/router"
import { createMemo, For, Loading, Match, Show, Switch, useContext } from "solid-js"
import { Markdown } from "../../components/Markdown"
import { VaultVersion } from "../../lib/vault-events"
import type { DirEntry, Doc, Entry, Frontmatter } from "../../lib/vault-types"
import { readEntry } from "../../server/vault"

const encode = (path: string) => path.split("/").map(encodeURIComponent).join("/")
const libraryHref = (path: string) => (path ? `/library/${encode(path)}` : "/library")
const rawHref = (path: string) => `/__study/raw/${encode(path)}`

export default function Library(props: RouteProps<"/library/*path">) {
  const version = useContext(VaultVersion)
  const rel = () => decodeURIComponent(props.params.path ?? "")
  const entry = createMemo(() => {
    version()
    return readEntry(rel())
  })

  return (
    <div class="flex flex-col gap-6">
      <Breadcrumbs path={rel()} />
      <Loading fallback={<p class="text-neutral-400">Loading…</p>}>
        <EntryView entry={entry()} />
      </Loading>
    </div>
  )
}

function Breadcrumbs(props: { path: string }) {
  const crumbs = () => {
    const parts = props.path ? props.path.split("/") : []
    return parts.map((name, i) => ({ name, path: parts.slice(0, i + 1).join("/") }))
  }
  return (
    <nav class="flex flex-wrap items-center gap-1 text-sm text-neutral-400">
      <a href="/library" class="hover:text-neutral-100">
        study
      </a>
      <For each={crumbs()}>
        {(c) => (
          <>
            <span>/</span>
            <a href={libraryHref(c.path)} class="hover:text-neutral-100">
              {c.name}
            </a>
          </>
        )}
      </For>
    </nav>
  )
}

function EntryView(props: { entry: Entry }) {
  return (
    <Switch>
      <Match when={props.entry.type === "dir" && props.entry}>
        {(dir) => <DirView entries={dir().entries} />}
      </Match>
      <Match when={props.entry.type === "doc" && props.entry}>
        {(doc) => <DocView doc={doc()} />}
      </Match>
      <Match when={props.entry.type === "file" && props.entry}>
        {(file) => (
          <div class="flex flex-col gap-6">
            <FilePreview path={file().path} mime={file().mime} size={file().size} />
            <Show when={file().notes}>{(notes) => <DocView doc={notes()} />}</Show>
          </div>
        )}
      </Match>
      <Match when={props.entry.type === "missing"}>
        <p class="text-neutral-400">
          Nothing at <code>study/{props.entry.path}</code>.
        </p>
      </Match>
    </Switch>
  )
}

function DirView(props: { entries: DirEntry[] }) {
  return (
    <Show when={props.entries.length > 0} fallback={<p class="text-neutral-400">Empty folder.</p>}>
      <ul class="divide-y divide-neutral-800 rounded-lg border border-neutral-800 bg-neutral-900">
        <For each={props.entries}>
          {(e) => (
            <li>
              <a
                href={libraryHref(e.path)}
                class="flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-neutral-800/60"
              >
                <span class="flex items-center gap-3">
                  <span class="w-5 text-center text-neutral-500" aria-hidden="true">
                    {e.type === "dir" ? "▸" : e.type === "doc" ? "≡" : "◆"}
                  </span>
                  <span>
                    <span class={{ "font-medium": e.type === "dir" }}>{e.title ?? e.name}</span>
                    <Show when={e.title}>
                      <span class="ml-2 text-xs text-neutral-500">{e.name}</span>
                    </Show>
                  </span>
                </span>
                <span class="flex gap-2 text-xs text-neutral-400">
                  <Show when={e.kind}>
                    <span>{e.kind}</span>
                  </Show>
                  <Show when={e.status}>
                    <span>· {e.status}</span>
                  </Show>
                  <Show when={e.hasNotes}>
                    <span>has notes</span>
                  </Show>
                </span>
              </a>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}

const META_KEYS = ["kind", "subject", "status", "topic", "level", "author", "created"]

function Meta(props: { frontmatter: Frontmatter }) {
  const items = () =>
    META_KEYS.filter((k) => props.frontmatter[k] !== undefined && props.frontmatter[k] !== null).map(
      (k) => ({ k, v: String(props.frontmatter[k]) }),
    )
  return (
    <Show when={items().length > 0}>
      <div class="flex flex-wrap gap-2">
        <For each={items()}>
          {(item) => (
            <span class="rounded-full bg-neutral-800 px-2.5 py-0.5 text-xs text-neutral-300">
              <span class="text-neutral-500">{item.k}:</span> {item.v}
            </span>
          )}
        </For>
      </div>
    </Show>
  )
}

function DocView(props: { doc: Doc }) {
  return (
    <div class="flex flex-col gap-4 rounded-xl border border-neutral-800 bg-neutral-900 p-6 sm:p-8">
      <Meta frontmatter={props.doc.frontmatter} />
      <Show
        when={
          props.doc.path.startsWith("practice/") &&
          ["practice", "assessment"].includes(String(props.doc.frontmatter.kind))
        }
      >
        <a
          href={`/practice/${props.doc.path.replace(/^practice\//, "")}`}
          class="self-start rounded-md bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-900 hover:bg-white"
        >
          Answer in the app →
        </a>
      </Show>
      <Markdown html={props.doc.html} />
    </div>
  )
}

function FilePreview(props: { path: string; mime: string; size: number }) {
  const name = () => props.path.split("/").pop()
  return (
    <div class="flex flex-col gap-3">
      <div class="flex items-center justify-between text-sm">
        <span class="font-medium">{name()}</span>
        <a href={rawHref(props.path)} target="_blank" class="text-neutral-400 underline hover:text-neutral-100">
          Open file ({Math.ceil(props.size / 1024)} KB)
        </a>
      </div>
      <Switch
        fallback={<p class="text-sm text-neutral-400">No preview for this file type ({props.mime}).</p>}
      >
        <Match when={props.mime === "application/pdf"}>
          <iframe
            src={rawHref(props.path)}
            title={name()}
            class="h-[80vh] w-full rounded-lg border border-neutral-800 bg-neutral-900"
          />
        </Match>
        <Match when={props.mime.startsWith("image/")}>
          <img src={rawHref(props.path)} alt={name()} class="max-h-[80vh] rounded-lg border border-neutral-800" />
        </Match>
        <Match when={props.mime.startsWith("audio/")}>
          <audio controls src={rawHref(props.path)} class="w-full" />
        </Match>
      </Switch>
    </div>
  )
}
