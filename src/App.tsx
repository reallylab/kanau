import { Loading } from "solid-js"
import { RunsPanel } from "./components/RunsPanel"
import { SyncButton, SyncNotice } from "./components/Sync"
import { ThemeSwitcher } from "./components/ThemeSwitcher"
import { VaultEvents } from "./lib/vault-events"
import { Router } from "./router"
import "katex/dist/katex.min.css"
import "./index.css"

const NAV = [
  { href: "/", label: "Today" },
  { href: "/progress", label: "Progress" },
  { href: "/library", label: "Library" },
  { href: "/attach", label: "Attach" },
  { href: "/profile", label: "Profile" },
]

export default function App() {
  return (
    <VaultEvents>
      <Router>
        {(props) => (
          <div class="min-h-screen bg-background-100 font-sans text-gray-1000">
            <header class="sticky top-0 z-10 border-b border-gray-alpha-400 bg-background-100/80 backdrop-blur">
              <nav class="mx-auto flex h-16 max-w-4xl items-center gap-1 px-6">
                <a href="/" class="mr-4 flex items-center gap-2 text-heading-16">
                  <span class="text-heading-20" aria-hidden="true">
                    叶
                  </span>
                  Kanau
                </a>
                {NAV.map((item) => (
                  <a
                    href={item.href}
                    class="rounded-md px-3 py-1.5 text-label-14 text-gray-900 transition-colors hover:bg-gray-alpha-200 hover:text-gray-1000 data-active:text-gray-1000"
                  >
                    {item.label}
                  </a>
                ))}
                <div class="ml-auto flex items-center gap-2">
                  <SyncButton />
                  <ThemeSwitcher />
                </div>
              </nav>
            </header>
            <main class="mx-auto max-w-4xl px-6 py-8 pb-32">
              <SyncNotice />
              {/* Route components are code-split: their first load is async. */}
              <Loading fallback={<p class="text-copy-14 text-gray-900">Loading…</p>}>{props.children}</Loading>
            </main>
            <RunsPanel />
          </div>
        )}
      </Router>
    </VaultEvents>
  )
}
