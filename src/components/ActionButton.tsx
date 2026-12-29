import { Button } from "@ui-sdk/solid/button"
import type { JSX } from "@solidjs/web"
import { createSignal, Show } from "solid-js"

/** ui-sdk Button that stays pending while the action runs and shows its error underneath. */
export function ActionButton(props: {
  onAction: () => Promise<unknown>
  children: JSX.Element
  solid?: boolean
  disabled?: boolean
  class?: string
}) {
  const [error, setError] = createSignal<string>()
  return (
    <span class="inline-flex flex-col items-start gap-1">
      <Button
        data-variant={props.solid ? "solid" : undefined}
        disabled={props.disabled}
        class={props.class}
        onClick={async () => {
          setError(undefined)
          try {
            await props.onAction()
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
          }
        }}
      >
        {props.children}
      </Button>
      <Show when={error()}>{(e) => <span class="text-xs text-red-300">{e()}</span>}</Show>
    </span>
  )
}
