import { useQueryClient } from "@tanstack/react-query";
import { FileUp, X } from "lucide-react";
import { useRef, useState } from "react";
import { errorMessage } from "../../api/client";
import { uploadDraft } from "../../api/content";
import { cn, formatFileSize } from "../../lib/utils";
import { MATERIAL_TYPE_LABELS, type MaterialType } from "../../types/material";
import Button, { IconButton } from "../ui/Button";
import { Input, Select } from "../ui/Field";
import { useToast } from "../../hooks/useToast";

const MAX_MB = 25;

interface Pending {
  key: string;
  file: File;
  title: string;
  type: MaterialType;
  week: string;
  progress: number;
  state: "ready" | "uploading" | "done" | "error";
  error?: string;
}

function guessType(name: string): MaterialType {
  const n = name.toLowerCase();
  if (/past|exam|question|pq/.test(n)) return "past_question";
  if (/slide|lecture|lec|ppt/.test(n)) return "slides";
  if (/note|handout|chapter/.test(n)) return "notes";
  return "other";
}

function guessWeek(name: string): string {
  const m = name.toLowerCase().match(/(?:week|wk|lecture|lec)[\s_-]*(\d{1,2})/);
  return m ? String(Number(m[1])) : "";
}

function titleFrom(name: string) {
  return name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

export default function MaterialUploader({ courseId }: { courseId: string }) {
  const [items, setItems] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const add = (files: FileList | File[]) => {
    const next: Pending[] = [];
    for (const file of Array.from(files)) {
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        toast.error(`${file.name} isn't a PDF.`);
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        toast.error(`${file.name} is larger than ${MAX_MB} MB.`);
        continue;
      }
      next.push({
        key: `${file.name}-${file.size}-${file.lastModified}`,
        file,
        title: titleFrom(file.name),
        type: guessType(file.name),
        week: guessWeek(file.name),
        progress: 0,
        state: "ready",
      });
    }
    setItems((prev) => [...prev.filter((p) => !next.some((n) => n.key === p.key)), ...next]);
  };

  const update = (key: string, patch: Partial<Pending>) =>
    setItems((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const uploadAll = async () => {
    const queue = items.filter((i) => i.state === "ready" || i.state === "error");
    let ok = 0;
    for (const item of queue) {
      update(item.key, { state: "uploading", progress: 0, error: undefined });
      try {
        await uploadDraft(
          courseId,
          { file: item.file, title: item.title.trim() || titleFrom(item.file.name), type: item.type, week: item.week ? Number(item.week) : null },
          (pct) => update(item.key, { progress: pct }),
        );
        update(item.key, { state: "done", progress: 100 });
        ok++;
      } catch (e) {
        update(item.key, { state: "error", error: errorMessage(e) });
      }
    }
    qc.invalidateQueries({ queryKey: ["drafts", courseId] });
    qc.invalidateQueries({ queryKey: ["lecturer-overview"] });
    if (ok)
      toast.success(
        `${ok} ${ok === 1 ? "file" : "files"} uploaded. We're organising the content; review and approve it before students see it.`,
      );
    setItems((prev) => prev.filter((p) => p.state !== "done"));
  };

  const busy = items.some((i) => i.state === "uploading");

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          add(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors",
          dragging ? "border-tide bg-tide-soft/60" : "border-line-strong bg-surface hover:border-tide/50",
        )}
      >
        <FileUp className="h-6 w-6 text-muted" strokeWidth={1.5} />
        <p className="mt-2 text-sm font-medium">Drop PDFs here or click to choose</p>
        <p className="mt-1 text-xs text-muted">
          Up to {MAX_MB} MB each. Text-based PDFs work best; scanned pages can't be read. You'll review the
          extracted content before anything is published.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <div className="rounded-lg border border-line bg-surface">
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.key} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_9rem_5rem_auto] sm:items-center">
                <div className="min-w-0">
                  <Input
                    value={item.title}
                    onChange={(e) => update(item.key, { title: e.target.value.slice(0, 200) })}
                    disabled={item.state === "uploading"}
                    aria-label="Title"
                  />
                  <p className="mt-1 truncate font-mono text-[0.6875rem] text-muted">
                    {item.file.name} · {formatFileSize(item.file.size)}
                    {item.error && <span className="ml-2 font-sans text-bad">{item.error}</span>}
                  </p>
                  {item.state === "uploading" && (
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/[0.06]">
                      <div className="h-full bg-tide transition-all" style={{ width: `${item.progress}%` }} />
                    </div>
                  )}
                </div>
                <Select
                  value={item.type}
                  onChange={(e) => update(item.key, { type: e.target.value as MaterialType })}
                  disabled={item.state === "uploading"}
                  aria-label="Type"
                >
                  {Object.entries(MATERIAL_TYPE_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={0}
                  max={52}
                  placeholder="Week"
                  value={item.week}
                  onChange={(e) => update(item.key, { week: e.target.value })}
                  disabled={item.state === "uploading"}
                  aria-label="Week"
                />
                <IconButton
                  label="Remove"
                  disabled={item.state === "uploading"}
                  onClick={() => setItems((prev) => prev.filter((p) => p.key !== item.key))}
                >
                  <X className="h-4 w-4" />
                </IconButton>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
            <Button variant="ghost" size="sm" onClick={() => setItems([])} disabled={busy}>
              Clear
            </Button>
            <Button size="sm" onClick={uploadAll} loading={busy}>
              Upload {items.length} for review
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
