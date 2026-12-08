import { BookOpenText, Download, FileText, GraduationCap, ListChecks, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { cn, formatDate, formatFileSize } from "../../lib/utils";
import { MATERIAL_TYPE_LABELS, type Material, type MaterialType } from "../../types/material";

import Badge from "../ui/Badge";
import { IconButton } from "../ui/Button";
import EmptyState from "../ui/EmptyState";

import MaterialStatus from "./MaterialStatus";
import { useOpenSource } from "../../hooks/useOpenSource";
import { lessonUrl } from "../../lib/urls";

const FILTERS: { label: string; value: MaterialType | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Slides", value: "slides" },
  { label: "Notes", value: "notes" },
  { label: "Past questions", value: "past_question" },
  { label: "Other", value: "other" },
];

export default function MaterialsList({
  materials,
  canStudy,
  onStudyGuide,
  onQuiz,
}: {
  materials: Material[];
  canStudy: boolean;
  onStudyGuide: (m: Material) => void;
  onQuiz: (m: Material) => void;
}) {
  const [filter, setFilter] = useState<MaterialType | "all">("all");
  const [query, setQuery] = useState("");
  const open = useOpenSource();

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = materials.filter(
      (m) =>
        (filter === "all" || m.type === filter) &&
        (!q || m.title.toLowerCase().includes(q) || m.file_name.toLowerCase().includes(q)),
    );
    const byWeek = new Map<string, Material[]>();
    for (const m of visible) {
      const key = m.week != null ? `Week ${m.week}` : "Unscheduled";
      byWeek.set(key, [...(byWeek.get(key) ?? []), m]);
    }
    return [...byWeek.entries()].sort(([a], [b]) => {
      if (a === "Unscheduled") return 1;
      if (b === "Unscheduled") return -1;
      return Number(a.slice(5)) - Number(b.slice(5));
    });
  }, [materials, filter, query]);

  if (!materials.length) {
    return (
      <EmptyState title="No materials yet">Your lecturer hasn't uploaded anything for this course.</EmptyState>
    );
  }

  const counts = materials.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.type]: (acc[m.type] ?? 0) + 1 }), {});

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.filter((f) => f.value === "all" || counts[f.value]).map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                filter === f.value ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-2 hover:border-ink/40",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title"
            className="h-8 w-full rounded-md border border-line-strong bg-surface pr-3 pl-8 text-sm focus:border-tide focus:outline-none"
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Nothing matches that filter.</p>
      ) : (
        <div className="space-y-8">
          {groups.map(([week, items]) => (
            <section key={week}>
              <h3 className="eyebrow mb-2">{week}</h3>
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {items.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                    <FileText className="h-5 w-5 shrink-0 text-muted" strokeWidth={1.5} />
                    <button
                      onClick={() => open({ url: m.file_url, title: m.title, page: 1 })}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-sm font-medium hover:text-tide">{m.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <Badge>{MATERIAL_TYPE_LABELS[m.type]}</Badge>
                        {m.page_count > 0 && <span>{m.page_count} pp</span>}
                        <span>{formatFileSize(m.file_size)}</span>
                        <span className="hidden sm:inline">{formatDate(m.created_at)}</span>
                        <MaterialStatus material={m} />
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center">
                      {m.section_count > 0 && (
                        <Link
                          to={lessonUrl(m.course_id, m.id)}
                          title="Read as a lesson"
                          aria-label={`Read ${m.title} as a lesson`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
                        >
                          <GraduationCap className="h-4 w-4" />
                        </Link>
                      )}
                      {canStudy && m.status === "ready" && (
                        <>
                          <IconButton label="Study guide" onClick={() => onStudyGuide(m)}>
                            <BookOpenText className="h-4 w-4" />
                          </IconButton>
                          <IconButton label="Practice quiz" onClick={() => onQuiz(m)}>
                            <ListChecks className="h-4 w-4" />
                          </IconButton>
                        </>
                      )}
                      <a
                        href={m.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Download"
                        aria-label={`Download ${m.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
