import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import { getAuditLogs, getPlatformStats } from "../../api/admin";
import { StatCard } from "../../components/cms/CmsKit";
import PageHeader from "../../components/ui/PageHeader";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { pluralize, timeAgo } from "../../lib/utils";

export default function CmsOverviewPage() {
  useDocumentTitle("Admin CMS");
  const { data: s } = useQuery({ queryKey: ["admin-stats"], queryFn: getPlatformStats, refetchInterval: 60_000 });
  const { data: recent } = useQuery({ queryKey: ["admin-audit", { page: 1 }], queryFn: () => getAuditLogs({ page: 1 }) });

  const attention: [number, string, string][] = s
    ? [
        [s.failed_materials, pluralize(s.failed_materials, "material") + " failed to index", "/cms/materials?status=failed"],
        [s.drafts_in_review, pluralize(s.drafts_in_review, "upload") + " waiting for lecturer approval", "/cms/materials?tab=drafts"],
        [s.needs_review, pluralize(s.needs_review, "AI answer") + " flagged for review", "/cms/conversations?filter=needs_review"],
        [s.unanswered_discussions, pluralize(s.unanswered_discussions, "community question") + " with no answers", "/cms/community?sort=unanswered"],
        [s.suspended_users, pluralize(s.suspended_users, "suspended account"), "/cms/users?status=suspended"],
      ]
    : [];
  const open = attention.filter(([n]) => n > 0);

  return (
    <div>
      <PageHeader eyebrow="Admin CMS" title="Platform overview" description="Everything on Eastern Tides, in one place." />
      {!s ? (
        <SkeletonRows />
      ) : (
        <div className="space-y-10">
          {open.length > 0 && (
            <section>
              <h2 className="eyebrow mb-3">Needs attention</h2>
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {open.map(([, label, to]) => (
                  <li key={to}>
                    <Link to={to} className="flex items-center gap-2.5 px-4 py-3 text-sm hover:bg-ink/[0.03]">
                      <AlertTriangle className="h-4 w-4 text-warn" aria-hidden />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="eyebrow mb-3">People</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Accounts" value={s.users} hint={`${s.students} students · ${s.lecturers} lecturers · ${s.admins} admins`} to="/cms/users" />
              <StatCard label="Active this week" value={s.active_users_last_7d} />
              <StatCard label="New this week" value={s.new_users_last_7d} />
              <StatCard label="Suspended" value={s.suspended_users} to="/cms/users?status=suspended" />
            </div>
          </section>

          <section>
            <h2 className="eyebrow mb-3">Content</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Courses" value={s.courses} hint={`${s.archived_courses} archived`} to="/cms/courses" />
              <StatCard
                label="Materials"
                value={s.materials}
                hint={s.failed_materials ? `${s.failed_materials} failed · ${s.processing_materials} indexing` : `${s.processing_materials} indexing`}
                alert={s.failed_materials > 0}
                to="/cms/materials"
              />
              <StatCard label="Verified FAQs" value={s.faqs} to="/cms/publishing" />
              <StatCard label="Announcements" value={s.announcements} to="/cms/publishing?tab=announcements" />
            </div>
          </section>

          <section>
            <h2 className="eyebrow mb-3">Learning</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Questions to the AI" value={s.questions} to="/cms/conversations" />
              <StatCard label="AI questions this week" value={s.questions_last_7d} hint={`${s.unanswered_last_7d} had no answer`} />
              <StatCard label="Community questions" value={s.discussions} hint={`${s.unanswered_discussions} unanswered`} to="/cms/community" />
              <StatCard label="Flagged answers" value={s.needs_review} to="/cms/conversations?filter=needs_review" />
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="eyebrow">Recent changes</h2>
              <Link to="/cms/audit" className="text-xs text-tide hover:underline">
                Full audit log
              </Link>
            </div>
            <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
              {recent?.items.slice(0, 8).map((l) => (
                <li key={l.id} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[8rem_12rem_minmax(0,1fr)]">
                  <span className="font-mono text-xs text-muted">{timeAgo(l.created_at)}</span>
                  <span className="font-mono text-xs">{l.action}</span>
                  <span className="truncate text-xs text-ink-2">{l.actor_email}</span>
                </li>
              ))}
              {recent && !recent.items.length && <li className="px-4 py-8 text-center text-sm text-muted">No activity yet.</li>}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
