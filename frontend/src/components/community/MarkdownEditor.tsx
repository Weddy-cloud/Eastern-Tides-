import { Bold, Code, Italic, Link2, List, SquareCode } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import Markdown from "../ui/Markdown";

type Mode = "write" | "preview";

const TOOLS: { label: string; icon: typeof Bold; before: string; after?: string; placeholder: string; block?: boolean }[] = [
  { label: "Bold", icon: Bold, before: "**", after: "**", placeholder: "bold text" },
  { label: "Italic", icon: Italic, before: "_", after: "_", placeholder: "italic text" },
  { label: "Inline code", icon: Code, before: "`", after: "`", placeholder: "code" },
  { label: "Code block", icon: SquareCode, before: "\n```\n", after: "\n```\n", placeholder: "paste code here", block: true },
  { label: "Bulleted list", icon: List, before: "\n- ", placeholder: "item", block: true },
  { label: "Link", icon: Link2, before: "[", after: "](https://)", placeholder: "link text" },
];

/** A textarea with formatting shortcuts and a rendered preview. Supports GitHub-flavoured Markdown. */
export default function MarkdownEditor({
  value,
  onChange,
  placeholder,
  rows = 8,
  maxLength = 20_000,
  label,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  label?: string;
  autoFocus?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("write");
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  const apply = (tool: (typeof TOOLS)[number]) => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end } = el;
    const selected = value.slice(start, end) || tool.placeholder;
    const next = value.slice(0, start) + tool.before + selected + (tool.after ?? "") + value.slice(end);
    onChange(next.slice(0, maxLength));
    requestAnimationFrame(() => {
      el.focus();
      const from = start + tool.before.length;
      el.setSelectionRange(from, from + selected.length);
    });
  };

  return (
    <div className="overflow-hidden rounded-md border border-line-strong bg-surface focus-within:border-tide focus-within:ring-2 focus-within:ring-tide/15">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-paper/60 px-2 py-1">
        <div role="tablist" className="flex gap-1">
          {(["write", "preview"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "rounded px-2 py-1 text-xs capitalize transition-colors",
                mode === m ? "bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-ink",
              )}
            >
              {m}
            </button>
          ))}
        </div>
        {mode === "write" && (
          <div className="flex">
            {TOOLS.map((t) => (
              <button
                key={t.label}
                type="button"
                title={t.label}
                aria-label={t.label}
                onClick={() => apply(t)}
                className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-ink/5 hover:text-ink"
              >
                <t.icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}
      </div>
      {mode === "write" ? (
        <textarea
          id={id}
          ref={ref}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, maxLength))}
          placeholder={placeholder}
          rows={rows}
          autoFocus={autoFocus}
          className="block w-full resize-y bg-transparent px-3 py-2.5 font-mono text-[0.8125rem] leading-relaxed text-ink placeholder:font-sans placeholder:text-muted/70 focus:outline-none"
        />
      ) : (
        <div className="min-h-[10rem] px-4 py-3">
          {value.trim() ? <Markdown text={value} /> : <p className="text-sm text-muted">Nothing to preview yet.</p>}
        </div>
      )}
      <div className="flex justify-between border-t border-line px-3 py-1 text-[0.6875rem] text-muted">
        <span>Markdown supported: **bold**, `code`, ```code blocks```, lists, tables</span>
        <span className="font-mono">
          {value.length.toLocaleString()}/{maxLength.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
