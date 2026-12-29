// Parses vault markdown (frontmatter + body) and renders it to safe HTML.
// Format rules: docs/study-format.md
import path from "node:path"
import { Marked, type Tokens } from "marked"
import { parse as parseYaml } from "yaml"

export type Frontmatter = Record<string, unknown>

export function splitFrontmatter(source: string): { frontmatter: Frontmatter; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source)
  if (!m) return { frontmatter: {}, body: source }
  let frontmatter: Frontmatter = {}
  try {
    const parsed = parseYaml(m[1])
    if (parsed && typeof parsed === "object") frontmatter = parsed as Frontmatter
  } catch {
    // Malformed frontmatter: show the doc anyway, without metadata.
  }
  return { frontmatter, body: source.slice(m[0].length) }
}

export function firstHeading(body: string): string | undefined {
  return /^#\s+(.+)$/m.exec(body)?.[1]?.trim()
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/** Map a link in a vault doc to an app URL. `docPath` is the vault-relative path of the doc. */
export function resolveHref(href: string, docPath: string, raw: boolean): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("#")) return href
  const [target, hash] = href.split("#", 2)
  const base = path.posix.dirname(docPath)
  const resolved = path.posix.normalize(
    target.startsWith("/") ? target.slice(1) : path.posix.join(base, target),
  )
  if (resolved.startsWith("..")) return "#"
  const encoded = resolved.split("/").map(encodeURIComponent).join("/")
  const url = raw ? `/__study/raw/${encoded}` : `/library/${encoded}`
  return hash ? `${url}#${hash}` : url
}

// `{漢字|かんじ}` → <ruby>
const ruby = {
  name: "ruby",
  level: "inline" as const,
  start: (src: string) => src.indexOf("{"),
  tokenizer(src: string) {
    const m = /^\{([^{}|\n]+)\|([^{}\n]+)\}/.exec(src)
    if (m) return { type: "ruby", raw: m[0], base: m[1], reading: m[2] }
    return undefined
  },
  renderer: (t: Tokens.Generic) =>
    `<ruby>${escapeHtml(t.base)}<rt>${escapeHtml(t.reading)}</rt></ruby>`,
}

export function renderMarkdown(body: string, docPath: string, opts: { breaks?: boolean } = {}): string {
  const md = new Marked({ gfm: true, breaks: opts.breaks ?? false })
  md.use({
    extensions: [ruby],
    walkTokens(token) {
      if (token.type === "link") token.href = resolveHref(token.href, docPath, false)
      if (token.type === "image") token.href = resolveHref(token.href, docPath, true)
    },
    renderer: {
      // Raw HTML is never trusted: comments are dropped, everything else is shown as text.
      html({ text }) {
        return /^\s*<!--[\s\S]*-->\s*$/.test(text) ? "" : escapeHtml(text)
      },
      // `## Q1 {#q1 type=choice status=graded}` → heading with id and data attributes.
      heading({ tokens, depth }) {
        let inner = this.parser.parseInline(tokens)
        let attrs = ""
        const m = /\s*\{#([\w-]+)([^}]*)\}\s*$/.exec(inner)
        if (m) {
          inner = inner.slice(0, m.index)
          attrs = ` id="${escapeHtml(m[1])}"`
          for (const [, k, v] of m[2].matchAll(/(\w+)=([\w-]+)/g)) {
            attrs += ` data-${escapeHtml(k)}="${escapeHtml(v)}"`
          }
        }
        return `<h${depth}${attrs}>${inner}</h${depth}>\n`
      },
    },
  })
  return md.parse(body, { async: false })
}
