import { Pin } from "lucide-react";
import { formatDate, timeAgo } from "../../lib/utils";
import type { Announcement } from "../../types/community";
import { CourseCode } from "../ui/Badge";
import EmptyState from "../ui/EmptyState";

export default function AnnouncementList({
  items,
  showCourse,
  actions,
}: {
  items: Announcement[];
  showCourse?: boolean;
  actions?: (a: Announcement) => React.ReactNode;
}) {
  if (!items.length) return <EmptyState title="No announcements">Updates from lecturers will show up here.</EmptyState>;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="rounded-lg border border-line bg-surface px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                {showCourse && <CourseCode code={a.course_code} />}
                {a.pinned && (
                  <span className="inline-flex items-center gap-1 text-[#8a4b0f]">
                    <Pin className="h-3 w-3" /> Pinned
                  </span>
                )}
                <time dateTime={a.created_at} title={formatDate(a.created_at)}>
                  {timeAgo(a.created_at)}
                </time>
                {a.author_name && <span>· {a.author_name}</span>}
              </div>
              <h3 className="font-sans text-[0.9375rem] font-semibold">{a.title}</h3>
            </div>
            {actions?.(a)}
          </div>
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-ink-2">{a.body}</p>
        </li>
      ))}
    </ul>
  );
}
