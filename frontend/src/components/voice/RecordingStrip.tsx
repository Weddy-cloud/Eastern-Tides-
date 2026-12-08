import { Check, Loader2, X } from "lucide-react";
import type { VoiceInputPhase } from "../../hooks/useVoiceInput";
import { cn } from "../../lib/utils";

function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Live microphone meter shown while a question is being recorded or transcribed. */
export default function RecordingStrip({
  phase,
  levels,
  elapsed,
  onStop,
  onCancel,
  hint,
}: {
  phase: VoiceInputPhase;
  /** Recent input levels (0–1), oldest first. */
  levels: number[];
  elapsed: number;
  onStop: () => void;
  onCancel: () => void;
  hint?: string;
}) {
  if (phase === "transcribing") {
    return (
      <div className="flex h-10 items-center gap-2 px-2 text-sm text-muted" aria-live="polite">
        <Loader2 className="h-4 w-4 animate-spin text-tide" /> Transcribing your question…
        <button type="button" onClick={onCancel} className="ml-auto text-xs hover:text-ink">
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-10 items-center gap-3 px-1" aria-live="polite">
      <button
        type="button"
        onClick={onCancel}
        aria-label="Discard recording"
        title="Discard (Esc)"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
      <span className="flex items-center gap-1.5 font-mono text-xs text-bad">
        <span className="h-2 w-2 animate-pulse rounded-full bg-bad" />
        {clock(elapsed)}
      </span>
      <div className="flex h-7 min-w-0 flex-1 items-center gap-[3px] overflow-hidden" aria-hidden>
        {levels.map((v, i) => (
          <span
            key={i}
            className={cn("w-[3px] shrink-0 rounded-full transition-[height] duration-75", v > 0.08 ? "bg-tide" : "bg-line-strong")}
            style={{ height: `${Math.max(12, Math.min(100, v * 100))}%` }}
          />
        ))}
      </div>
      {hint && <span className="hidden text-xs text-muted sm:inline">{hint}</span>}
      <button
        type="button"
        onClick={onStop}
        aria-label="Finish recording"
        title="Done"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-tide text-on-accent hover:bg-tide-hover"
      >
        <Check className="h-4 w-4" />
      </button>
    </div>
  );
}
