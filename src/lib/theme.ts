/** Theme preference (CLAUDE.md §2 Theme). A UI preference, so it lives in localStorage, not in study/. */
export type Theme = "light" | "dark" | "system"

export const THEME_KEY = "kanau-theme"

export function readTheme(): Theme {
  if (typeof document === "undefined") return "dark"
  const t = document.documentElement.dataset.theme
  return t === "light" || t === "system" ? t : "dark"
}

/** Applies the theme to <html> (index.css switches color-scheme on data-theme) and saves it. */
export function applyTheme(theme: Theme) {
  if (theme === "dark") delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this page.
  }
}
