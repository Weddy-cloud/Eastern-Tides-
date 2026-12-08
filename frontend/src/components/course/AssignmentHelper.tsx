import { useMutation } from "@tanstack/react-query";
import { FileText, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { searchAssignment } from "../../api/chat";
import { errorMessage } from "../../api/client";

import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import { Textarea } from "../ui/Field";
import { useOpenSource } from "../../hooks/useOpenSource";

export default function AssignmentHelper({ courseId }: { courseId: string }) {
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const open = useOpenSource();
  const search = useMutation({ mutationFn: (q: string) => searchAssignment(courseId, q) });

  const run = (q: string) => q.trim() && search.mutate(q.trim());

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div>
        <h2 className="text-xl">Find the right pages for an assignment</h2>
        <p className="mt-1.5 text-sm text-muted">
          Paste the question. You'll get a reading list of the most relevant pages, not an answer — the work is still yours.
        </p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(text);
          }}
        >
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 5000))}
            rows={8}
            placeholder="e.g. Compare array-based and linked-list implementations of a queue, with time complexities…"
            aria-label="Assignment question"
          />
          <div className="flex items-center justify-between">
            <span className="font-mono text-[0.6875rem] text-muted">{text.length}/5000</span>
            <div className="flex gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const content = (await f.text()).slice(0, 5000);
                  setText(content);
                  run(content);
                  e.target.value = "";
                }}
              />
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" /> .txt file
              </Button>
              <Button type="submit" size="sm" loading={search.isPending} disabled={!text.trim()}>
                Find pages
              </Button>
            </div>
          </div>
        </form>
      </div>

      <div>
        {search.isError ? (
          <p className="text-sm text-bad">{errorMessage(search.error)}</p>
        ) : !search.data ? (
          <div className="hidden h-full items-center justify-center rounded-lg border border-dashed border-line-strong p-10 text-center text-sm text-muted lg:flex">
            Your reading list will appear here.
          </div>
        ) : search.data.no_results ? (
          <EmptyState title="Nothing relevant found">
            Try different wording, or check that the materials for this topic have been uploaded.
          </EmptyState>
        ) : (
          <ol className="space-y-3">
            {search.data.sources.map((s, i) => (
              <li key={s.material_id} className="rounded-lg border border-line bg-surface p-4">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="flex items-center gap-1.5 text-sm font-medium">
                        <FileText className="h-4 w-4 text-muted" strokeWidth={1.5} />
                        {s.material_title}
                      </p>
                      <span className="shrink-0 font-mono text-[0.6875rem] text-muted" title="Relevance">
                        {Math.round(s.relevance_score * 100)}%
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-3 border-l-2 border-sun/50 pl-3 text-[0.8125rem] leading-relaxed text-ink-2">
                      {s.snippet}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {s.pages.map((p) => (
                        <button
                          key={p}
                          onClick={() => open({ url: s.file_url, page: p, title: s.material_title, snippet: p === s.best_page ? s.snippet : undefined })}
                          className="rounded-sm border border-line-strong px-2 py-0.5 font-mono text-[0.6875rem] text-ink-2 hover:border-tide hover:text-tide"
                        >
                          p. {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
