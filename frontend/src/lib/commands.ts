import type { ReactNode } from "react";

export interface Command {
  id: string;
  group: string;
  label: string;
  /** Extra words that should match, e.g. a course's department. Not displayed. */
  keywords?: string;
  hint?: string;
  icon?: ReactNode;
  perform: () => void;
}

/**
 * Scores how well `query` matches `label` (+ `keywords`). Every query word must appear somewhere;
 * matches at the start of the label or of a word rank higher. Returns null for no match.
 */
export function scoreCommand(query: string, label: string, keywords = ""): number | null {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  const lowerLabel = label.toLowerCase();
  const haystack = `${lowerLabel} ${keywords.toLowerCase()}`;
  let score = 0;
  for (const word of words) {
    const at = haystack.indexOf(word);
    if (at === -1) return null;
    if (lowerLabel.startsWith(word)) score += 4;
    else if (new RegExp(`(^|[\\s\\-_/·(])${escapeRegExp(word)}`).test(lowerLabel)) score += 3;
    else if (at < lowerLabel.length) score += 2;
    else score += 1; // matched only in keywords
  }
  return score;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Filters and ranks commands. Groups keep their original order; items rank by score within a group. */
export function filterCommands<T extends Command>(commands: T[], query: string): T[] {
  if (!query.trim()) return commands;
  const groupOrder = new Map<string, number>();
  commands.forEach((c) => groupOrder.has(c.group) || groupOrder.set(c.group, groupOrder.size));
  return commands
    .map((c, index) => ({ c, index, score: scoreCommand(query, c.label, c.keywords) }))
    .filter((x): x is { c: T; index: number; score: number } => x.score !== null)
    .sort(
      (a, b) =>
        groupOrder.get(a.c.group)! - groupOrder.get(b.c.group)! || b.score - a.score || a.index - b.index,
    )
    .map((x) => x.c);
}

/** De-duplicates by id, keeping the first occurrence. */
export function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

const OPEN_PALETTE = "et:open-command-palette";
const OPEN_SHORTCUTS = "et:open-shortcuts";

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_PALETTE));
}

export function openShortcuts() {
  window.dispatchEvent(new Event(OPEN_SHORTCUTS));
}

export const COMMAND_EVENTS = { OPEN_PALETTE, OPEN_SHORTCUTS } as const;

export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
export const MOD_KEY = IS_MAC ? "⌘" : "Ctrl";
