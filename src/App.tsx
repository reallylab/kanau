import { Loading } from "solid-js"
import { RunsPanel } from "./components/RunsPanel"
import { VaultEvents } from "./lib/vault-events"
import { Router } from "./router"
import "./index.css"

const NAV = [
  { href: "/", label: "Today" },
  { href: "/library", label: "Library" },
  { href: "/attach", label: "Attach" },
  { href: "/profile", label: "Profile" },
]

export default function App() {
  return (
    <VaultEvents>
      <Router>
        {(props) => (
          <div class="min-h-screen bg-neutral-950 text-neutral-100">
            <header class="sticky top-0 z-10 border-b border-neutral-800 bg-neutral-950/90 backdrop-blur">
              <nav class="mx-auto flex max-w-4xl items-center gap-6 px-6 py-3">
                <a href="/" class="font-semibold tracking-tight text-neutral-50">
                  Kanau
                </a>
                {NAV.map((item) => (
                  <a
                    href={item.href}
                    class="text-sm text-neutral-400 hover:text-neutral-100 data-active:font-medium data-active:text-neutral-50"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </header>
            <main class="mx-auto max-w-4xl px-6 py-8 pb-32">
              {/* Route components are code-split: their first load is async. */}
              <Loading fallback={<p class="text-neutral-500">Loading…</p>}>{props.children}</Loading>
            </main>
            <RunsPanel />
          </div>
        )}
      </Router>
    </VaultEvents>
  )
}
