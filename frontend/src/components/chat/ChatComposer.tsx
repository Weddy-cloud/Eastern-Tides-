import { ArrowUp, Mic, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import type { VoiceInputPhase } from "../../hooks/useVoiceInput";
import { cn } from "../../lib/utils";
import RecordingStrip from "../voice/RecordingStrip";

export interface ComposerVoice {
  phase: VoiceInputPhase;
  levels: number[];
  elapsed: number;
  onMic: () => void;
  onStop: () => void;
  onCancel: () => void;
}

export default function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  busy,
  voice,
  placeholder = "Ask about this course…",
  autoFocus,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  busy: boolean;
  /** Present when voice input is available. */
  voice?: ComposerVoice;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const capturing = voice && voice.phase !== "idle";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value, capturing]);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") voice.onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [capturing, voice]);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    onSend(trimmed);
    onChange("");
  };

  return (
    <div className="rounded-lg border border-line-strong bg-surface p-2 transition-colors focus-within:border-tide focus-within:ring-2 focus-within:ring-tide/10">
      {capturing ? (
        <RecordingStrip
          phase={voice.phase}
          levels={voice.levels}
          elapsed={voice.elapsed}
          onStop={voice.onStop}
          onCancel={voice.onCancel}
          hint="Speak your question"
        />
      ) : (
        <>
          <textarea
            ref={ref}
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => onChange(e.target.value.slice(0, 2000))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            placeholder={placeholder}
            aria-label="Your question"
            className="block max-h-[200px] w-full resize-none bg-transparent px-2 py-1.5 text-[0.9375rem] leading-relaxed placeholder:text-muted/70 focus:outline-none"
          />
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <span className="text-[0.6875rem] text-muted">
              <kbd className="font-mono">Enter</kbd> to send · <kbd className="font-mono">Shift+Enter</kbd> new line
            </span>
            <div className="flex items-center gap-1">
              {voice && (
                <button
                  type="button"
                  onClick={voice.onMic}
                  disabled={busy}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-ink/5 hover:text-ink disabled:opacity-40"
                  aria-label="Ask with your voice"
                  title="Ask with your voice"
                >
                  <Mic className="h-4 w-4" />
                </button>
              )}
              {busy ? (
                <button
                  onClick={onStop}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-ink text-paper hover:bg-ink-2"
                  aria-label="Stop generating"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={!value.trim()}
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                    value.trim() ? "bg-tide text-on-accent hover:bg-tide-hover" : "bg-ink/[0.06] text-muted",
                  )}
                  aria-label="Send"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
