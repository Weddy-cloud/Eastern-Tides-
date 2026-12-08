import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";

export default function ChatComposer({
  onSend,
  onStop,
  busy,
  placeholder = "Ask about this course…",
  autoFocus,
}: {
  onSend: (text: string) => void;
  onStop: () => void;
  busy: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    onSend(trimmed);
    setText("");
  };

  return (
    <div className="rounded-lg border border-line-strong bg-surface p-2 transition-colors focus-within:border-tide focus-within:ring-2 focus-within:ring-tide/10">
      <textarea
        ref={ref}
        value={text}
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value.slice(0, 2000))}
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
      <div className="flex items-center justify-between px-1 pt-1">
        <span className="text-[0.6875rem] text-muted">
          <kbd className="font-mono">Enter</kbd> to send · <kbd className="font-mono">Shift+Enter</kbd> new line
        </span>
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
            disabled={!text.trim()}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
              text.trim() ? "bg-tide text-on-accent hover:bg-tide-hover" : "bg-ink/[0.06] text-muted",
            )}
            aria-label="Send"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
