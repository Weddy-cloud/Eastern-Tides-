import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { getCourseOutline } from "../../api/content";
import { pluralize } from "../../lib/utils";
import { MATERIAL_TYPE_LABELS } from "../../types/material";
import Badge from "../ui/Badge";
import EmptyState from "../ui/EmptyState";
import { SkeletonRows } from "../ui/Skeleton";

export const lessonUrl = (courseId: string, materialId: string, sectionId?: string) =>
  `/courses/${courseId}/lessons/${materialId}${sectionId ? `#section-${sectionId}` : ""}`;

/** The course's approved content, week by week. Students read it in the lesson reader. */
export default function LessonsOutline({ courseId }: { courseId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["course-outline", courseId], queryFn: () => getCourseOutline(courseId) });

  if (isLoading) return <SkeletonRows rows={4} />;
  if (!data?.length)
    return (
      <EmptyState title="No lessons yet">
        Lessons appear here once your lecturer approves the content of an uploaded material. The PDFs are in the Materials tab.
      </EmptyState>
    );

  return (
    <ol className="max-w-3xl space-y-4">
      {data.map((m) => (
        <li key={m.material_id} className="rounded-lg border border-line bg-surface">
          <Link to={lessonUrl(courseId, m.material_id)} className="group block px-5 pt-4 pb-3">
            <p className="eyebrow mb-1 flex items-center gap-2">
              {m.week != null ? `Week ${m.week}` : "Unscheduled"}
              <Badge>{MATERIAL_TYPE_LABELS[m.type]}</Badge>
            </p>
            <h3 className="flex items-center justify-between gap-3 text-lg group-hover:text-tide">
              {m.title}
              <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-tide" />
            </h3>
            {m.summary && <p className="mt-1 line-clamp-2 text-sm text-muted">{m.summary}</p>}
          </Link>
          <details className="group/d border-t border-line">
            <summary className="cursor-pointer list-none px-5 py-2 text-xs text-muted hover:text-ink">
              <span className="group-open/d:hidden">Show {pluralize(m.sections.length, "section")}</span>
              <span className="hidden group-open/d:inline">Hide sections</span>
            </summary>
            <ol className="space-y-0.5 px-5 pb-4">
              {m.sections.map((s, i) => (
                <li key={s.id}>
                  <Link to={lessonUrl(courseId, m.material_id, s.id)} className="flex gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-paper">
                    <span className="w-5 shrink-0 font-mono text-xs leading-5 text-muted">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block text-ink-2">{s.title}</span>
                      {s.summary && <span className="block truncate text-xs text-muted">{s.summary}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </details>
        </li>
      ))}
    </ol>
  );
}
