import { Loader2, Pause, Play, Square, Volume2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { useSpeechConfig, useSpeechPlayer } from "../../hooks/useSpeech";
import { useToast } from "../../hooks/useToast";
import { player, warmSpeech } from "../../lib/speechPlayer";
import { cn } from "../../lib/utils";

/** Read a piece of Markdown aloud. Shows pause/stop while it's the thing playing. */
export default function ListenButton({
  id,
  text,
  label = "Listen",
  className,
}: {
  id: string;
  text: string;
  label?: string;
  className?: string;
}) {
  const config = useSpeechConfig();
  const snap = useSpeechPlayer();
  const toast = useToast();
  const lastError = useRef(0);

  const mine = snap.ownerId === id;
  const status = mine ? snap.status : "idle";

  useEffect(() => {
    if (snap.error && snap.error.ownerId === id && snap.error.at > lastError.current) {
      lastError.current = snap.error.at;
      toast.error(snap.error.message);
    }
  }, [snap.error, id, toast]);

  if (!config || !text.trim()) return null;

  const pill = "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors";

  if (status === "idle") {
    return (
      <button
        type="button"
        onMouseEnter={warmSpeech}
        onFocus={warmSpeech}
        onClick={() => {
          player.unlock();
          player.speak(id, text);
        }}
        className={cn(pill, "text-muted hover:bg-ink/5 hover:text-ink", className)}
        title="Read aloud"
      >
        <Volume2 className="h-3.5 w-3.5" /> {label}
      </button>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-md bg-tide-soft text-tide-ink", className)}>
      {status === "loading" ? (
        <span className={cn(pill, "cursor-default")} aria-live="polite">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Preparing audio…
        </span>
      ) : status === "playing" ? (
        <button type="button" onClick={() => player.pause()} className={cn(pill, "hover:bg-tide/10")} aria-label="Pause">
          <Pause className="h-3.5 w-3.5 fill-current" />
          <SpeakingBars />
        </button>
      ) : (
        <button type="button" onClick={() => player.resume()} className={cn(pill, "hover:bg-tide/10")} aria-label="Resume">
          <Play className="h-3.5 w-3.5 fill-current" /> Paused
        </button>
      )}
      <button
        type="button"
        onClick={() => player.stop()}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-tide/10"
        aria-label="Stop reading"
        title="Stop"
      >
        <Square className="h-3 w-3 fill-current" />
      </button>
    </span>
  );
}

export function SpeakingBars({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex h-3 items-end gap-[2px]", className)} aria-label="Speaking">
      {[0, 200, 400, 100].map((delay) => (
        <span
          key={delay}
          className="w-[3px] animate-[speak_900ms_ease-in-out_infinite] rounded-full bg-current"
          style={{ animationDelay: `${delay}ms`, height: "100%" }}
        />
      ))}
    </span>
  );
}
