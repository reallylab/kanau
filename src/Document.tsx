import type { ParentProps } from "solid-js"
import { HydrationScript } from "@solidjs/web"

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
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  )
}
