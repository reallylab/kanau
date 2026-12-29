import type { JSX } from "@solidjs/web"

/** Geist button variants and sizes. Styled in index.css on `[data-slot="button"]`. */
export type ButtonVariant = "default" | "secondary" | "tertiary" | "error"
export type ButtonSize = "tiny" | "small" | "medium" | "large"

/** Data attributes that give an element the Geist button look. */
export function buttonAttrs(variant: ButtonVariant = "secondary", size: ButtonSize = "medium") {
  return {
    "data-slot": "button",
    "data-variant": variant === "secondary" ? undefined : variant,
    "data-size": size === "medium" ? undefined : size,
  }
}

/** A link that looks like a Geist button. */
export function LinkButton(props: {
  href: string
  variant?: ButtonVariant
  size?: ButtonSize
  class?: string
  children: JSX.Element
}) {
  return (
    <a href={props.href} class={["self-start", props.class]} {...buttonAttrs(props.variant, props.size)}>
      {props.children}
    </a>
  )
}

export type BadgeColor = "gray" | "blue" | "amber" | "red" | "green"

// Geist subtle badge: 200 fill, 900 text (gray uses 1000 text for contrast).
const BADGE_COLOR: Record<BadgeColor, string> = {
  gray: "bg-gray-200 text-gray-1000",
  blue: "bg-blue-200 text-blue-900",
  amber: "bg-amber-200 text-amber-900",
  red: "bg-red-200 text-red-900",
  green: "bg-green-200 text-green-900",
}

/** Geist badge (small, pill, subtle contrast). */
export function Badge(props: { color?: BadgeColor; class?: string; children: JSX.Element }) {
  return (
    <span
      class={[
        "inline-flex h-5 shrink-0 items-center rounded-full px-2 text-label-12 font-medium whitespace-nowrap",
        BADGE_COLOR[props.color ?? "gray"],
        props.class,
      ]}
    >
      {props.children}
    </span>
  )
}
