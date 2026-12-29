// Local-only HTTP endpoints for the study vault, mounted on the Vite dev/preview server:
//   GET  /__study/events      Server-Sent Events: file changes + runner state (HubEvent JSON)
//   GET  /__study/raw/<path>  raw file bytes (PDFs, images, audio) from study/
//   POST /__study/upload      attach a file: body = bytes, ?name=&subject=&note=
import { createReadStream, mkdirSync, watch, type FSWatcher } from "node:fs"
import { stat } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import type { Connect, Plugin } from "vite"
import type { HubEvent } from "../lib/vault-types.ts"
import {
  STUDY_DIR,
  appendSessionEvent,
  exists,
  localDate,
  localTimestamp,
  mimeOf,
  resolveStudyPath,
  slugify,
  writeAtomic,
} from "./fs.ts"
import { getHub } from "./hub.ts"
import { readSubjects } from "./profile.ts"
import { syncOnStartup } from "./sync.ts"
import { listRuns } from "./runner.ts"

const MAX_UPLOAD = 50 * 1024 * 1024

export function studyVault(): Plugin {
  let watcher: FSWatcher | undefined
  let pending = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | undefined

  function startWatcher() {
    if (watcher) return
    mkdirSync(STUDY_DIR, { recursive: true })
    watcher = watch(STUDY_DIR, { recursive: true }, (_event, file) => {
      if (!file || file.split(/[\\/]/).some((part) => part.startsWith("."))) return
      pending.add(file.split("\\").join("/"))
      clearTimeout(timer)
      timer = setTimeout(() => {
        getHub().emit({ type: "files", paths: [...pending] })
        pending = new Set()
      }, 100)
    })
  }

  function events(req: IncomingMessage, res: ServerResponse) {
    startWatcher()
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    })
    const send = (event: HubEvent) => res.write(`data: ${JSON.stringify(event)}\n\n`)
    send({ type: "runs", runs: listRuns() })
    const unsubscribe = getHub().subscribe(send)
    const ping = setInterval(() => res.write(": ping\n\n"), 25_000)
    req.on("close", () => {
      clearInterval(ping)
      unsubscribe()
    })
  }

  async function raw(url: string, res: ServerResponse) {
    try {
      const rel = decodeURIComponent(url.split("?")[0])
      const abs = await resolveStudyPath(rel)
      const info = await stat(abs)
      if (!info.isFile()) throw Object.assign(new Error("not a file"), { code: "ENOENT" })
      const mime = mimeOf(abs)
      res.writeHead(200, {
        "Content-Type": mime,
        "Content-Length": info.size,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-cache",
        // Vault files are data: never let one (e.g. an SVG) run script in the app's origin.
        // PDFs are exempt: Chrome refuses to render them in a sandboxed document.
        ...(mime === "application/pdf" ? {} : { "Content-Security-Policy": "sandbox" }),
      })
      createReadStream(abs).pipe(res)
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      res.statusCode = code === "ENOENT" ? 404 : 403
      res.end(code === "ENOENT" ? "Not found" : "Forbidden")
    }
  }

  /** Only the app itself may write: reject cross-site requests to this localhost server. */
  function sameOrigin(req: IncomingMessage): boolean {
    const origin = req.headers.origin
    return !!origin && origin === `http://${req.headers.host}`
  }

  async function upload(req: IncomingMessage, res: ServerResponse) {
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" })
      res.end(JSON.stringify(body))
    }
    if (!sameOrigin(req)) return reply(403, { error: "Cross-origin upload refused" })
    const url = new URL(req.url ?? "", "http://localhost")
    const name = url.searchParams.get("name") ?? ""
    const subject = url.searchParams.get("subject") ?? "general"
    const note = url.searchParams.get("note") ?? ""
    if (!name) return reply(400, { error: "Missing file name" })
    // `general` or one of the subjects declared in profile.md.
    if (subject !== "general" && !(await readSubjects()).some((s) => s.id === subject)) {
      return reply(400, { error: "Unknown subject" })
    }

    const chunks: Buffer[] = []
    let size = 0
    try {
      for await (const chunk of req) {
        size += chunk.length
        if (size > MAX_UPLOAD) return reply(413, { error: "File is larger than 50 MB" })
        chunks.push(chunk as Buffer)
      }
      const ext = path.extname(name).toLowerCase()
      const base = slugify(path.basename(name, path.extname(name)))
      const dir = `attachments/${localDate()}`
      let file = `${base}${ext}`
      for (let i = 2; await exists(`${dir}/${file}`); i++) file = `${base}-${i}${ext}`
      await writeAtomic(`${dir}/${file}`, Buffer.concat(chunks))
      await writeAtomic(
        `${dir}/${file}.md`,
        [
          "---",
          "kind: attachment",
          `subject: ${subject}`,
          `file: ${file}`,
          `original_name: ${JSON.stringify(name)}`,
          `added: ${localTimestamp()}`,
          "author: user",
          "derived: false",
          "---",
          "",
          `# ${name}`,
          "",
          "## User note",
          "",
          note.trim() || "(none)",
          "",
          "## Agent notes",
          "",
        ].join("\n"),
      )
      await appendSessionEvent(`Attached ${dir}/${file}`, `Subject: ${subject}.${note.trim() ? ` Note: ${note.trim()}` : ""}`)
      reply(200, { path: `${dir}/${file}` })
    } catch (err) {
      reply(500, { error: (err as Error).message })
    }
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url ?? ""
    if (req.method === "POST" && url.startsWith("/__study/upload")) return void upload(req, res)
    if (req.method !== "GET" && req.method !== "HEAD") return next()
    if (url === "/__study/events") return events(req, res)
    if (url.startsWith("/__study/raw/")) return void raw(url.slice("/__study/raw/".length), res)
    next()
  }

  function close() {
    watcher?.close()
    watcher = undefined
  }

  return {
    name: "kanau:study-vault",
    configureServer(server) {
      server.middlewares.use(middleware)
      server.httpServer?.on("close", close)
      // Opt-in "Sync when the app starts" (off unless the user turned it on in Profile → Sync).
      server.httpServer?.once("listening", () => void syncOnStartup())
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
      server.httpServer?.on("close", close)
      server.httpServer?.once("listening", () => void syncOnStartup())
    },
  }
}
