import { Input } from "@ui-sdk/solid/input"
import { Button } from "@ui-sdk/solid/button"
import { createMemo, createSignal, Loading, Show, useContext } from "solid-js"
import { VaultVersion } from "../lib/vault-events"
import type { SyncStatus } from "../lib/vault-types"
import { getSyncStatus, runSync, setupSync, turnOffSync } from "../server/actions"
import { ActionButton } from "./ActionButton"
import { Badge, buttonAttrs } from "./ui"

// Shared by the header button and the Profile panel, so an action in one refreshes both.
// (study/.git is a dotfolder, so git's own writes don't bump VaultVersion.)
const [tick, setTick] = createSignal(0)

/** Sync status, refreshed when study/ changes or after any sync action. */
function useSyncStatus() {
  const version = useContext(VaultVersion)
  const status = createMemo(() => {
    version()
    tick()
    return getSyncStatus()
  })
  return { status, refresh: () => setTick((t) => t + 1) }
}

function pendingText(s: SyncStatus): string {
  if (s.changes > 0) return `${s.changes} changed ${s.changes === 1 ? "file" : "files"} not synced yet`
  if (s.unpushed > 0) return "Saved on this machine, not pushed yet"
  return "Up to date"
}

function when(iso: string | null): string {
  if (!iso) return "never"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function syncSummary(r: { committed: number; pulled: number }): string {
  const parts = [r.committed ? `${r.committed} ${r.committed === 1 ? "file" : "files"} saved` : "No new changes"]
  if (r.pulled) parts.push(`${r.pulled} ${r.pulled === 1 ? "update" : "updates"} pulled`)
  return `${parts.join(", ")}. Up to date.`
}

/** Header button: only shown once sync is set up. */
export function SyncButton() {
  const { status, refresh } = useSyncStatus()
  const [busy, setBusy] = createSignal(false)
  const [message, setMessage] = createSignal<{ text: string; error: boolean } | null>(null)

  async function sync() {
    setBusy(true)
    setMessage(null)
    try {
      const r = await runSync()
      setMessage({ text: syncSummary(r), error: false })
      setTimeout(() => setMessage(null), 4000)
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err), error: true })
    } finally {
      setBusy(false)
      refresh()
    }
  }

  return (
    <Loading fallback={null}>
      <Show when={status().remote}>
        <div class="relative">
          <Button
            data-slot="button"
            data-size="small"
            disabled={busy()}
            onClick={sync}
            title={`Sync study folder with ${status().remote}`}
          >
            {busy() ? "Syncing…" : "Sync"}
            <Show when={!busy() && (status().changes > 0 || status().unpushed > 0)}>
              <Badge color="blue">{status().changes || "•"}</Badge>
            </Show>
          </Button>
          <Show when={message()}>
            {(m) => (
              <div
                role="status"
                class={[
                  "material-menu absolute top-full right-0 z-30 mt-2 w-72 px-3 py-2 text-label-13",
                  m().error ? "text-red-900" : "text-gray-1000",
                ]}
              >
                {m().text}
              </div>
            )}
          </Show>
        </div>
      </Show>
    </Loading>
  )
}

/** Profile page section: turn sync on, change it, sync now, or turn it off. */
export function SyncSettingsPanel() {
  const { status, refresh } = useSyncStatus()
  const [editing, setEditing] = createSignal(false)
  const [done, setDone] = createSignal<string | null>(null)

  return (
    <section class="flex flex-col gap-3">
      <div class="flex items-center gap-2">
        <h2 class="text-heading-20">Sync</h2>
        <Badge>Optional</Badge>
      </div>
      <p class="text-copy-14 text-gray-900">
        Back up your study folder to a git repository you own and keep it in step across machines. Use a{" "}
        <strong class="font-medium text-gray-1000">private</strong> repository: it holds your profile and answers.
        Nothing leaves this machine until you click Sync.
      </p>
      <div class="material-medium flex flex-col gap-4 p-5">
        <Loading fallback={<p class="text-copy-14 text-gray-900">Loading…</p>}>
          <Show
            when={status().git}
            fallback={<p class="text-copy-14 text-gray-900">Git isn't installed on this machine, so sync is unavailable.</p>}
          >
            <Show
              when={status().remote && !editing()}
              fallback={
                <SyncForm
                  status={status()}
                  onSaved={() => {
                    setEditing(false)
                    refresh()
                  }}
                  onCancel={status().remote ? () => setEditing(false) : undefined}
                />
              }
            >
              <div class="flex flex-col gap-1">
                <p class="flex items-center gap-2 text-label-14">
                  <Badge color="green">On</Badge>
                  <code class="truncate text-label-13 text-gray-1000">{status().remote}</code>
                </p>
                <p class="text-copy-14 text-gray-900">
                  {pendingText(status())} · last sync {when(status().lastSync)}
                </p>
              </div>
              <div class="flex flex-wrap items-start gap-2">
                <ActionButton
                  variant="default"
                  onAction={async () => {
                    setDone(null)
                    try {
                      setDone(syncSummary(await runSync()))
                    } finally {
                      refresh()
                    }
                  }}
                >
                  Sync now
                </ActionButton>
                <Button data-slot="button" onClick={() => setEditing(true)}>
                  Change settings
                </Button>
                <ActionButton
                  variant="tertiary"
                  onAction={async () => {
                    setDone(null)
                    try {
                      await turnOffSync()
                    } finally {
                      refresh()
                    }
                  }}
                >
                  Turn off
                </ActionButton>
              </div>
              <Show when={done()}>{(d) => <p class="text-copy-14 text-green-900">{d()}</p>}</Show>
            </Show>
          </Show>
        </Loading>
      </div>
    </section>
  )
}

function SyncForm(props: { status: SyncStatus; onSaved: () => void; onCancel?: () => void }) {
  const [url, setUrl] = createSignal(() => props.status.remote ?? "")
  const [name, setName] = createSignal(() => props.status.name ?? "")
  const [email, setEmail] = createSignal(() => props.status.email ?? "")

  return (
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-2">
        <span class="text-label-14 font-medium">Repository URL</span>
        <Input value={url()} onValueChange={(v) => setUrl(v)} placeholder="git@github.com:you/kanau-study.git" />
        <span class="text-label-12 text-gray-900">
          SSH works best: this machine's SSH key needs access to the repository. The app can't type passwords.
        </span>
      </label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="flex flex-col gap-2">
          <span class="text-label-14 font-medium">
            Commit name <span class="font-normal text-gray-900">(optional)</span>
          </span>
          <Input value={name()} onValueChange={(v) => setName(v)} placeholder="Uses your git setting if empty" />
        </label>
        <label class="flex flex-col gap-2">
          <span class="text-label-14 font-medium">
            Commit email <span class="font-normal text-gray-900">(optional)</span>
          </span>
          <Input value={email()} onValueChange={(v) => setEmail(v)} placeholder="Uses your git setting if empty" />
        </label>
      </div>
      <div class="flex items-start gap-2">
        <ActionButton
          variant="default"
          disabled={!url().trim()}
          onAction={async () => {
            // Server function arguments must be plain JSON: always send strings.
            await setupSync({ url: url(), name: name(), email: email() })
            props.onSaved()
          }}
        >
          {props.status.remote ? "Save settings" : "Turn on sync"}
        </ActionButton>
        <Show when={props.onCancel}>
          {(cancel) => (
            <button type="button" {...buttonAttrs("tertiary")} onClick={() => cancel()()}>
              Cancel
            </button>
          )}
        </Show>
      </div>
    </div>
  )
}
