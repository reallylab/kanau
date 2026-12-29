import type { RouteProps } from "@solidjs/router"
import { createMemo, For, Loading, Match, Show, Switch, useContext } from "solid-js"
import { Markdown } from "../../components/Markdown"
import { LinkButton } from "../../components/ui"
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
      <Loading fallback={<p class="text-gray-900">Loading…</p>}>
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
    <nav class="flex flex-wrap items-center gap-1 text-copy-14 text-gray-900">
      <a href="/library" class="hover:text-gray-1000">
        study
      </a>
      <For each={crumbs()}>
        {(c) => (
          <>
            <span>/</span>
            <a href={libraryHref(c.path)} class="hover:text-gray-1000">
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
        <p class="text-gray-900">
          Nothing at <code>study/{props.entry.path}</code>.
        </p>
      </Match>
    </Switch>
  )
}

function DirView(props: { entries: DirEntry[] }) {
  return (
    <Show when={props.entries.length > 0} fallback={<p class="text-gray-900">Empty folder.</p>}>
      <ul class="divide-y divide-gray-alpha-400 material-base">
        <For each={props.entries}>
          {(e) => (
            <li>
              <a
                href={libraryHref(e.path)}
                class="flex items-center justify-between gap-4 px-4 py-2.5 hover:bg-gray-alpha-100"
              >
                <span class="flex items-center gap-3">
                  <span class="w-5 text-center text-gray-900" aria-hidden="true">
                    {e.type === "dir" ? "▸" : e.type === "doc" ? "≡" : "◆"}
                  </span>
                  <span>
                    <span class={{ "font-medium": e.type === "dir" }}>{e.title ?? e.name}</span>
                    <Show when={e.title}>
                      <span class="ml-2 text-label-12 text-gray-900">{e.name}</span>
                    </Show>
                  </span>
                </span>
                <span class="flex gap-2 text-label-12 text-gray-900">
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
            <span class="rounded-full bg-gray-alpha-200 px-2.5 py-0.5 text-label-12 text-gray-1000">
              <span class="text-gray-900">{item.k}:</span> {item.v}
            </span>
          )}
        </For>
      </div>
    </Show>
  )
}

function DocView(props: { doc: Doc }) {
  return (
    <div class="flex flex-col gap-4 material-medium p-6 sm:p-8">
      <Meta frontmatter={props.doc.frontmatter} />
      <Show
        when={
          props.doc.path.startsWith("practice/") &&
          ["practice", "assessment"].includes(String(props.doc.frontmatter.kind))
        }
      >
        <LinkButton href={`/practice/${props.doc.path.replace(/^practice\//, "")}`} variant="default" size="small">
          Answer in the app →
        </LinkButton>
      </Show>
      <Markdown html={props.doc.html} />
    </div>
  )
}

function FilePreview(props: { path: string; mime: string; size: number }) {
  const name = () => props.path.split("/").pop()
  return (
    <div class="flex flex-col gap-3">
      <div class="flex items-center justify-between text-copy-14">
        <span class="text-label-14 font-medium">{name()}</span>
        <a href={rawHref(props.path)} target="_blank" class="text-gray-900 underline hover:text-gray-1000">
          Open file ({Math.ceil(props.size / 1024)} KB)
        </a>
      </div>
      <Switch
        fallback={<p class="text-copy-14 text-gray-900">No preview for this file type ({props.mime}).</p>}
      >
        <Match when={props.mime === "application/pdf"}>
          <iframe
            src={rawHref(props.path)}
            title={name()}
            class="h-[80vh] w-full material-base"
          />
        </Match>
        <Match when={props.mime.startsWith("image/")}>
          <img src={rawHref(props.path)} alt={name()} class="max-h-[80vh] rounded-md border border-gray-alpha-400" />
        </Match>
        <Match when={props.mime.startsWith("audio/")}>
          <audio controls src={rawHref(props.path)} class="w-full" />
        </Match>
      </Switch>
    </div>
  )
}
