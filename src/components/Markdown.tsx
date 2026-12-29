/** Renders vault HTML produced by src/server/markdown.ts (raw HTML already escaped there). */
export function Markdown(props: { html: string; class?: string }) {
  return (
    <article
      class={[
        "prose prose-invert prose-neutral max-w-none prose-headings:scroll-mt-20",
        "prose-code:before:content-none prose-code:after:content-none",
        "prose-code:rounded prose-code:bg-neutral-800 prose-code:px-1 prose-code:py-0.5 prose-code:font-normal",
        props.class,
      ]}
      innerHTML={props.html}
    />
  )
}
