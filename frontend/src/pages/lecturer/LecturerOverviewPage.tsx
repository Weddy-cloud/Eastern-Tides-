import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, FileCheck2, Inbox, Loader2, Plus, Upload, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { getLecturerOverview } from "../../api/lecturer";
import Badge, { CourseCode } from "../../components/ui/Badge";
import { ButtonLink } from "../../components/ui/Button";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import { SkeletonRows } from "../../components/ui/Skeleton";
import Stat from "../../components/ui/Stat";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { pluralize } from "../../lib/utils";
import type { LecturerCourseSummary } from "../../types/lecturer";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

const manage = (id: string, tab?: string) => `/lecturer/courses/${id}${tab ? `?tab=${tab}` : ""}`;

function CourseLine({ c }: { c: LecturerCourseSummary }) {
  const total = c.materials.ready + c.materials.processing + c.materials.queued + c.materials.failed;
  const indexing = c.materials.processing + c.materials.queued;
  return (
    <li className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto]">
      <CourseCode code={c.code} />
      <div className="min-w-0">
        <Link to={manage(c.id)} className="block truncate font-medium hover:text-tide">
          {c.title}
        </Link>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>{pluralize(c.student_count, "student")}</span>
          <span>·</span>
          <span>
            {c.materials.ready}/{total} materials ready
          </span>
          <span>·</span>
          <span>{pluralize(c.questions_7d, "question")} this week</span>
          {indexing > 0 && (
            <Badge tone="tide">
              <Loader2 className="h-3 w-3 animate-spin" /> {indexing} indexing
            </Badge>
          )}
          {c.materials.failed > 0 && <Badge tone="bad">{c.materials.failed} failed</Badge>}
          {c.drafts_to_review > 0 && <Badge tone="sun">{c.drafts_to_review} to approve</Badge>}
          {c.drafts_processing > 0 && (
            <Badge tone="tide">
              <Loader2 className="h-3 w-3 animate-spin" /> {c.drafts_processing} preparing
            </Badge>
          )}
          {c.is_archived && <Badge>Archived</Badge>}
          {!c.is_owner && <Badge>Co-lecturer</Badge>}
        </p>
      </div>
      <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
        <ButtonLink to={manage(c.id, "materials")} variant="secondary" size="sm">
          <Upload className="h-3.5 w-3.5" /> Upload
        </ButtonLink>
        <ButtonLink to={manage(c.id, "inbox")} variant={c.open_reviews ? "primary" : "ghost"} size="sm">
          <Inbox className="h-3.5 w-3.5" /> Inbox{c.open_reviews ? ` (${c.open_reviews})` : ""}
        </ButtonLink>
      </div>
    </li>
  );
}

export default function LecturerOverviewPage() {
  useDocumentTitle("Lecturer portal");
  const { data: user } = useCurrentUser();
  const { data, isLoading } = useQuery({
    queryKey: ["lecturer-overview"],
    queryFn: getLecturerOverview,
    // Keep indexing progress live without the lecturer refreshing.
    refetchInterval: (q) =>
      q.state.data?.totals.indexing || q.state.data?.courses.some((c) => c.drafts_processing) ? 5_000 : false,
  });

  const totals = data?.totals;
  const active = data?.courses.filter((c) => !c.is_archived) ?? [];
  const reviewCourses = active.filter((c) => c.open_reviews > 0);
  const draftCourses = active.filter((c) => c.drafts_to_review > 0);
  const discussionCourses = active.filter((c) => c.unanswered_discussions > 0);
  const attention =
    (data?.failed_materials.length ?? 0) + reviewCourses.length + draftCourses.length + discussionCourses.length;

  return (
    <div>
      <PageHeader
        eyebrow="Lecturer portal"
        title={user?.first_name ? `Welcome back, ${user.first_name}` : "Overview"}
        description="Everything that needs you across the courses you teach: uploads, unanswered questions and activity."
        actions={
          <ButtonLink to="/lecturer/courses?new=1">
            <Plus className="h-4 w-4" /> New course
          </ButtonLink>
        }
      />

      {isLoading || !data || !totals ? (
        <SkeletonRows rows={4} />
      ) : data.courses.length === 0 ? (
        <EmptyState
          title="You aren't teaching any courses yet"
          action={<ButtonLink to="/lecturer/courses?new=1">Create a course</ButtonLink>}
        >
          Create a course, then upload slides, notes and past questions. Students get an assistant that answers only from
          what you upload, and anything it can't answer comes back to your review inbox.
        </EmptyState>
      ) : (
        <div className="space-y-10">
          <section className="grid grid-cols-2 gap-6 rounded-lg border border-line bg-surface p-5 sm:grid-cols-4 sm:gap-4">
            <Stat label="Active courses" value={totals.courses} hint={pluralize(totals.materials, "material")} />
            <Stat label="Students" value={totals.students} hint="enrolled across your courses" />
            <Stat label="To review" value={totals.open_reviews} hint="distinct unanswered or downvoted questions" />
            <Stat
              label="Questions (7 days)"
              value={totals.questions_7d}
              hint={totals.questions_7d ? `${totals.unanswered_7d} without an answer` : "no activity yet"}
            />
          </section>

          <section>
            <h2 className="mb-3 text-xl">Needs your attention</h2>
            {attention === 0 ? (
              <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm text-muted">
                All caught up. Nothing failed to index and no questions are waiting for you.
              </p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {draftCourses.map((c) => (
                  <li key={`drafts-${c.id}`}>
                    <Link to={manage(c.id, "materials")} className="flex items-start gap-3 px-4 py-3 hover:bg-paper/70">
                      <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-sun" />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="font-mono text-xs text-tide">{c.code}</span>{" "}
                        {pluralize(c.drafts_to_review, "upload")} ready for your review before students see {c.drafts_to_review === 1 ? "it" : "them"}
                      </span>
                      <span className="text-xs text-tide">Review</span>
                    </Link>
                  </li>
                ))}
                {data.failed_materials.map((m) => (
                  <li key={m.id}>
                    <Link to={manage(m.course_id, "materials")} className="flex items-start gap-3 px-4 py-3 hover:bg-paper/70">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">
                          <span className="font-mono text-xs text-tide">{m.course_code}</span> “{m.title}” couldn't be indexed
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted">{m.error || "Open the course to retry."}</span>
                      </span>
                      <span className="text-xs text-tide">Fix</span>
                    </Link>
                  </li>
                ))}
                {reviewCourses.map((c) => (
                  <li key={c.id}>
                    <Link to={manage(c.id, "inbox")} className="flex items-start gap-3 px-4 py-3 hover:bg-paper/70">
                      <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-sun" />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="font-mono text-xs text-tide">{c.code}</span>{" "}
                        {pluralize(c.open_reviews, "question")} the assistant couldn't answer well
                      </span>
                      <span className="text-xs text-tide">Answer</span>
                    </Link>
                  </li>
                ))}
                {discussionCourses.map((c) => (
                  <li key={`disc-${c.id}`}>
                    <Link to={manage(c.id, "discussions")} className="flex items-start gap-3 px-4 py-3 hover:bg-paper/70">
                      <Users className="mt-0.5 h-4 w-4 shrink-0 text-tide" />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="font-mono text-xs text-tide">{c.code}</span>{" "}
                        {pluralize(c.unanswered_discussions, "community question")} without an answer
                      </span>
                      <span className="text-xs text-tide">Reply</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-xl">Your courses</h2>
              <Link to="/lecturer/courses" className="text-sm text-tide hover:underline">
                Manage all
              </Link>
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {data.courses.map((c) => (
                <CourseLine key={c.id} c={c} />
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
