import { Loader2, Mic, Square, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { SpeakingBars } from "./ListenButton";

export type VoiceModeState = "idle" | "listening" | "transcribing" | "thinking" | "speaking";

const COPY: Record<VoiceModeState, { title: string; sub: string }> = {
  idle: { title: "Tap to talk", sub: "Ask your question out loud. You'll hear the answer." },
  listening: { title: "Listening…", sub: "Pause when you're done, or tap to finish." },
  transcribing: { title: "Got it, transcribing…", sub: "Turning your question into text." },
  thinking: { title: "Thinking…", sub: "Searching the course materials." },
  speaking: { title: "Speaking", sub: "Tap to interrupt and ask something else." },
};

/** Hands-free conversation: speak, hear the answer, and it listens again for the follow-up. */
export default function VoiceModeBar({
  state,
  level,
  notice,
  onOrb,
  onExit,
}: {
  state: VoiceModeState;
  level: number;
  notice?: string | null;
  onOrb: () => void;
  onExit: () => void;
}) {
  const copy = COPY[state];
  const scale = state === "listening" ? 1 + Math.min(level, 1) * 0.6 : 1;

  return (
    <div className="mb-3 flex items-center gap-4 rounded-lg border border-tide/30 bg-tide-soft/60 px-4 py-3">
      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 rounded-full bg-tide/20 transition-transform duration-100",
            (state === "speaking" || state === "thinking") && "animate-pulse",
          )}
          style={{ transform: `scale(${scale})` }}
        />
        <button
          type="button"
          onClick={onOrb}
          disabled={state === "transcribing"}
          aria-label={state === "listening" ? "Finish speaking" : state === "speaking" ? "Interrupt and talk" : "Talk"}
          className={cn(
            "relative inline-flex h-12 w-12 items-center justify-center rounded-full shadow-sm transition-colors",
            state === "listening" ? "bg-bad text-on-accent" : "bg-tide text-on-accent hover:bg-tide-hover",
          )}
        >
          {state === "transcribing" || state === "thinking" ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : state === "speaking" ? (
            <SpeakingBars className="h-4" />
          ) : state === "listening" ? (
            <Square className="h-4 w-4 fill-current" />
          ) : (
            <Mic className="h-5 w-5" />
          )}
        </button>
      </div>
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-sm font-medium text-tide-ink">{copy.title}</p>
        <p className="truncate text-xs text-muted">{notice || copy.sub}</p>
      </div>
      <button
        type="button"
        onClick={onExit}
        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-muted hover:bg-ink/5 hover:text-ink"
      >
        <X className="h-3.5 w-3.5" /> Exit voice mode
      </button>
    </div>
  );
}
