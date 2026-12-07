import { X } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/utils";

export const MAX_TAGS = 5;

export function normalizeTag(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#.-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 24);
}

export function TagChip({ tag, onClick, active }: { tag: string; onClick?: () => void; active?: boolean }) {
  const cls = cn(
    "inline-flex items-center rounded-sm px-1.5 py-0.5 font-mono text-[0.6875rem] transition-colors",
    active ? "bg-tide text-white" : "bg-tide-soft text-tide-ink",
    onClick && !active && "hover:bg-tide/15",
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {tag}
    </button>
  ) : (
    <span className={cls}>{tag}</span>
  );
}

export default function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
}: {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState("");
  const full = value.length >= MAX_TAGS;

  const add = (raw: string) => {
    const tag = normalizeTag(raw);
    if (tag && !value.includes(tag) && !full) onChange([...value, tag]);
    setDraft("");
  };

  const unused = suggestions.filter((s) => !value.includes(s) && (!draft || s.includes(normalizeTag(draft)))).slice(0, 8);

  return (
    <div>
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2 py-1.5 focus-within:border-tide focus-within:ring-2 focus-within:ring-tide/15">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-sm bg-tide-soft py-0.5 pr-0.5 pl-1.5 font-mono text-[0.6875rem] text-tide-ink">
            {t}
            <button
              type="button"
              onClick={() => onChange(value.filter((v) => v !== t))}
              aria-label={`Remove tag ${t}`}
              className="rounded-sm p-0.5 hover:bg-tide/15"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          disabled={full}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,\s]$/.test(v)) add(v);
            else setDraft(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => draft && add(draft)}
          placeholder={full ? "" : value.length ? "Add another" : "e.g. linq, async, week-5"}
          className="min-w-[8rem] flex-1 bg-transparent text-sm focus:outline-none"
        />
      </div>
      {unused.length > 0 && !full && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span>Popular:</span>
          {unused.map((s) => (
            <TagChip key={s} tag={s} onClick={() => add(s)} />
          ))}
        </div>
      )}
    </div>
  );
}
