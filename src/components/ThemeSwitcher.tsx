import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control"
import type { JSX } from "@solidjs/web"
import { createSignal, For } from "solid-js"
import { applyTheme, readTheme, type Theme } from "../lib/theme"

function Icon(props: { children: JSX.Element }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {props.children}
    </svg>
  )
}

const OPTIONS: { value: Theme; label: string; icon: () => JSX.Element }[] = [
  {
    value: "light",
    label: "Light theme",
    icon: () => (
      <Icon>
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
      </Icon>
    ),
  },
  {
    value: "dark",
    label: "Dark theme",
    icon: () => (
      <Icon>
        <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z" />
      </Icon>
    ),
  },
  {
    value: "system",
    label: "System theme",
    icon: () => (
      <Icon>
        <rect x="1.5" y="2.5" width="13" height="9" rx="1.5" />
        <path d="M5.5 14h5M8 11.5V14" />
      </Icon>
    ),
  },
]

/** Geist-style Light / Dark / System switch. The choice is a UI preference kept in localStorage. */
export function ThemeSwitcher() {
  const [theme, setTheme] = createSignal<Theme>(readTheme())
  return (
    <SegmentedControl
      aria-label="Theme"
      value={theme()}
      onValueChange={(v) => {
        if (v !== "light" && v !== "dark" && v !== "system") return
        setTheme(v)
        applyTheme(v)
      }}
      data-size="small"
    >
      <SegmentedControlIndicator />
      <For each={OPTIONS}>
        {(o) => (
          <SegmentedControlItem value={o.value} aria-label={o.label} title={o.label}>
            {o.icon()}
          </SegmentedControlItem>
        )}
      </For>
    </SegmentedControl>
  )
}
