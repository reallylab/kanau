import type { ParentProps } from "solid-js"
import { HydrationScript } from "@solidjs/web"
import { THEME_KEY } from "./lib/theme"

const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="system")document.documentElement.dataset.theme=t}catch(e){}`

// Document shell (replaces index.html). Renders the full <html> and ships no
// client JS. <HydrationScript /> is stripped in client mode and activates
// under `ssr: true`.
export default function Document(props: ParentProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Kanau</title>
        {/* Apply the saved theme before first paint (no flash). Dark when nothing is saved. */}
        <script innerHTML={THEME_SCRIPT} />
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  )
}
