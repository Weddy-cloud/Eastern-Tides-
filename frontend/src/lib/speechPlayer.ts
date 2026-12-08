import { synthesize, warmUpSpeech } from "../api/speech";
import { splitForSpeech, toSpeakable } from "./speech";
import { silentClipUrl } from "./wav";

/* ---------- Listener preferences (persisted) ---------- */

export interface VoicePrefs {
  voice: string | null;
  rate: number;
  /** Read every new chat answer aloud, even when not in voice mode. */
  autoRead: boolean;
}

const PREFS_KEY = "et.voice-prefs";
const DEFAULT_PREFS: VoicePrefs = { voice: null, rate: 1, autoRead: false };

function loadPrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs: VoicePrefs = typeof localStorage === "undefined" ? DEFAULT_PREFS : loadPrefs();
const prefListeners = new Set<() => void>();

export const voicePrefs = {
  get: () => prefs,
  subscribe(fn: () => void) {
    prefListeners.add(fn);
    return () => void prefListeners.delete(fn);
  },
  set(update: Partial<VoicePrefs>) {
    prefs = { ...prefs, ...update };
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* private mode */
    }
    if (update.rate !== undefined) player.applyRate();
    prefListeners.forEach((f) => f());
  },
};

/* ---------- Warm-up ---------- */

let lastWarm = 0;

/** The speech host sleeps when idle and takes a while to wake; nudge it before the user needs it. */
export function warmSpeech() {
  if (Date.now() - lastWarm < 5 * 60_000) return;
  lastWarm = Date.now();
  void warmUpSpeech();
}

/* ---------- Player ---------- */

export type PlayerStatus = "idle" | "loading" | "playing" | "paused";

export interface PlayerSnapshot {
  ownerId: string | null;
  status: PlayerStatus;
  /** Set when an owner's audio played to the end (not when it was stopped). */
  finished: { ownerId: string; at: number } | null;
  error: { ownerId: string; message: string; at: number } | null;
}

interface Item {
  text: string;
  blob?: Promise<Blob>;
}

const CACHE_LIMIT = 40;
const PREFETCH = 2;

/**
 * One audio output for the whole app, so two things never talk at once. Text is split into
 * chunks that are synthesized ahead of playback; text can keep arriving while it plays
 * (for answers that are still streaming) until `finish` is called.
 */
class SpeechPlayer {
  private audio: HTMLAudioElement | null = null;
  private queue: Item[] = [];
  private open = false;
  private busy = false;
  private chunks = 0;
  private session = 0;
  private controller: AbortController | null = null;
  private currentUrl: string | null = null;
  private cache = new Map<string, Blob>();
  private listeners = new Set<() => void>();
  private snapshot: PlayerSnapshot = { ownerId: null, status: "idle", finished: null, error: null };

  getSnapshot = () => this.snapshot;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  private set(update: Partial<PlayerSnapshot>) {
    this.snapshot = { ...this.snapshot, ...update };
    this.listeners.forEach((f) => f());
  }

  private el(): HTMLAudioElement {
    if (!this.audio) {
      const a = new Audio();
      a.preload = "auto";
      a.addEventListener("ended", () => {
        if (this.currentUrl && a.src === this.currentUrl) void this.playNext();
      });
      a.addEventListener("error", () => {
        if (this.currentUrl && a.src === this.currentUrl) void this.playNext();
      });
      this.audio = a;
    }
    return this.audio;
  }

  /** Call from a click/tap handler: mobile browsers only allow later programmatic playback after this. */
  unlock() {
    if (this.snapshot.status !== "idle") return;
    const a = this.el();
    a.src = silentClipUrl();
    a.play().catch(() => {});
  }

  applyRate() {
    if (this.audio) this.audio.playbackRate = prefs.rate;
  }

  /** Read a whole piece of Markdown aloud, replacing whatever is playing. */
  speak(ownerId: string, markdown: string) {
    this.start(ownerId);
    this.append(ownerId, toSpeakable(markdown));
    this.finish(ownerId);
  }

  /** Begin an open-ended read-aloud; feed it with `append` and close it with `finish`. */
  start(ownerId: string) {
    this.stop();
    this.session += 1;
    this.controller = new AbortController();
    this.open = true;
    this.chunks = 0;
    this.set({ ownerId, status: "loading", error: null });
  }

  append(ownerId: string, speakable: string) {
    if (ownerId !== this.snapshot.ownerId || !speakable.trim()) return;
    const pieces = splitForSpeech(speakable, { firstMax: this.chunks === 0 ? 220 : 700, max: 700 });
    this.chunks += pieces.length;
    this.queue.push(...pieces.map((text) => ({ text })));
    this.prefetch();
    if (!this.busy) void this.playNext();
  }

  finish(ownerId: string) {
    if (ownerId !== this.snapshot.ownerId) return;
    this.open = false;
    if (!this.busy && !this.queue.length) this.end(true);
  }

  pause() {
    if (this.snapshot.status !== "playing") return;
    this.audio?.pause();
    this.set({ status: "paused" });
  }

  resume() {
    if (this.snapshot.status !== "paused" || !this.audio) return;
    this.audio.play().then(
      () => this.set({ status: "playing" }),
      () => this.stop(),
    );
  }

  stop() {
    this.session += 1;
    this.controller?.abort();
    this.controller = null;
    this.queue = [];
    this.open = false;
    this.busy = false;
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
    }
    this.releaseUrl();
    if (this.snapshot.status !== "idle" || this.snapshot.ownerId) this.set({ ownerId: null, status: "idle" });
  }

  private releaseUrl() {
    if (this.currentUrl) URL.revokeObjectURL(this.currentUrl);
    this.currentUrl = null;
  }

  private end(finished: boolean) {
    const ownerId = this.snapshot.ownerId;
    this.busy = false;
    this.open = false;
    this.releaseUrl();
    this.set({
      ownerId: null,
      status: "idle",
      finished: finished && ownerId ? { ownerId, at: Date.now() } : this.snapshot.finished,
    });
  }

  private fail(err: unknown) {
    const ownerId = this.snapshot.ownerId ?? "";
    const blocked = err instanceof DOMException && err.name === "NotAllowedError";
    this.stop();
    this.set({
      error: {
        ownerId,
        message: blocked ? "Your browser blocked audio playback. Press play to listen." : "Couldn't read this aloud. Try again.",
        at: Date.now(),
      },
    });
  }

  private fetch(text: string): Promise<Blob> {
    const key = `${prefs.voice ?? ""}|${text}`;
    const hit = this.cache.get(key);
    if (hit) return Promise.resolve(hit);
    const p = synthesize(text, prefs.voice ?? undefined, this.controller?.signal).then((blob) => {
      this.cache.set(key, blob);
      if (this.cache.size > CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value!);
      return blob;
    });
    p.catch(() => {});
    return p;
  }

  private prefetch() {
    for (const item of this.queue.slice(0, PREFETCH)) item.blob ??= this.fetch(item.text);
  }

  private async playNext() {
    const session = this.session;
    const item = this.queue.shift();
    if (!item) {
      this.busy = false;
      if (this.open) this.set({ status: "loading" });
      else this.end(true);
      return;
    }
    this.busy = true;
    if (this.snapshot.status !== "paused") this.set({ status: "loading" });
    this.prefetch();
    let blob: Blob;
    try {
      blob = await (item.blob ?? this.fetch(item.text));
    } catch (err) {
      if (session === this.session) this.fail(err);
      return;
    }
    if (session !== this.session) return;
    const a = this.el();
    this.releaseUrl();
    this.currentUrl = URL.createObjectURL(blob);
    a.src = this.currentUrl;
    a.playbackRate = prefs.rate;
    if (this.snapshot.status === "paused") return;
    try {
      await a.play();
      if (session === this.session) this.set({ status: "playing" });
    } catch (err) {
      if (session === this.session) this.fail(err);
    }
  }
}

export const player = new SpeechPlayer();
