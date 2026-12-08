export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

/** Must match the key read by public/theme-init.js, which applies the theme before first paint. */
export const THEME_STORAGE_KEY = "et-theme";

const META_COLORS: Record<ResolvedTheme, string> = { light: "#0e4d4a", dark: "#111315" };
const DARK_QUERY = "(prefers-color-scheme: dark)";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.(DARK_QUERY).matches;
}

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : "system";
  } catch {
    return "system"; // Storage can be blocked (private mode, strict cookie settings).
  }
}

function apply(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META_COLORS[resolved]);
}

export interface ThemeSnapshot {
  preference: ThemePreference;
  resolved: ResolvedTheme;
}

let snapshot: ThemeSnapshot = { preference: "system", resolved: "light" };
const listeners = new Set<() => void>();
let initialised = false;

function update() {
  const preference = readPreference();
  const resolved = resolveTheme(preference, systemPrefersDark());
  if (preference !== snapshot.preference || resolved !== snapshot.resolved) {
    snapshot = { preference, resolved };
    listeners.forEach((l) => l());
  }
  apply(resolved);
}

function init() {
  if (initialised || typeof window === "undefined") return;
  initialised = true;
  update();
  window.matchMedia?.(DARK_QUERY).addEventListener?.("change", update);
  // Keep other tabs in step when the preference changes.
  window.addEventListener("storage", (e) => e.key === THEME_STORAGE_KEY && update());
}

export const themeStore = {
  subscribe(listener: () => void) {
    init();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot(): ThemeSnapshot {
    init();
    return snapshot;
  },
  setPreference(preference: ThemePreference) {
    try {
      if (preference === "system") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      /* Not persisted; still applied for this page view below. */
    }
    const resolved = resolveTheme(preference, systemPrefersDark());
    snapshot = { preference, resolved };
    apply(resolved);
    listeners.forEach((l) => l());
  },
};
