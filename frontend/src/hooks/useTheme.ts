import { useSyncExternalStore } from "react";
import { themeStore, type ThemePreference, type ThemeSnapshot } from "../lib/theme";

export function useTheme(): ThemeSnapshot & { setPreference: (p: ThemePreference) => void } {
  const snapshot = useSyncExternalStore(themeStore.subscribe, themeStore.getSnapshot, themeStore.getSnapshot);
  return { ...snapshot, setPreference: themeStore.setPreference };
}
