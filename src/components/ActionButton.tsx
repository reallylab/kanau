import { Button } from "@ui-sdk/solid/button"
import type { JSX } from "@solidjs/web"
import { createSignal, Show } from "solid-js"
import { buttonAttrs, type ButtonSize, type ButtonVariant } from "./ui"

/** Geist-styled ui-sdk Button that stays pending while the action runs and shows its error underneath. */
export function ActionButton(props: {
  onAction: () => Promise<unknown>
  children: JSX.Element
  variant?: ButtonVariant
  size?: ButtonSize
  disabled?: boolean
  class?: string
}) {
  const [error, setError] = createSignal<string>()
  const [pending, setPending] = createSignal(false)
  const attrs = () => buttonAttrs(props.variant, props.size)
  return (
    <span class="inline-flex flex-col items-start gap-1">
      <Button
        data-variant={attrs()["data-variant"]}
        data-size={attrs()["data-size"]}
        disabled={props.disabled || pending()}
        class={props.class}
        onClick={async () => {
          setError(undefined)
          setPending(true)
          try {
            await props.onAction()
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
          } finally {
            setPending(false)
          }
        }}
      >
        {props.children}
      </Button>
      <Show when={error()}>{(e) => <span class="max-w-80 text-label-13 text-red-900">{e()}</span>}</Show>
    </span>
  )
}
