import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { getAnnouncementFeed } from "../api/community";
import { getCourses } from "../api/courses";
import { getProgress } from "../api/study";
import AnnouncementList from "../components/course/AnnouncementList";
import CourseRow from "../components/course/CourseRow";
import { ButtonLink } from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import { SkeletonRows } from "../components/ui/Skeleton";
import Stat from "../components/ui/Stat";
import { STAFF_HOME, isStaff, useCurrentUser } from "../hooks/useCurrentUser";
import { greeting, pluralize, timeAgo } from "../lib/utils";

export default function DashboardPage() {
  const { data: user } = useCurrentUser();
  const staff = isStaff(user);

  const enrolledQ = useQuery({
    queryKey: ["courses", { enrolled: true }],
    queryFn: () => getCourses({ enrolled: true, limit: 50 }),
  });
  const teachingQ = useQuery({
    queryKey: ["courses", { mine: true, limit: 1 }],
    queryFn: () => getCourses({ mine: true, limit: 1 }),
    enabled: staff,
  });
  const feedQ = useQuery({ queryKey: ["announcement-feed"], queryFn: () => getAnnouncementFeed(6) });
  const progressQ = useQuery({ queryKey: ["progress"], queryFn: () => getProgress() });

  const progress = progressQ.data;
  const [now] = useState(() => new Date());
  const today = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <header className="mb-10">
        <p className="eyebrow">{today}</p>
        <h1 className="mt-2 text-[2rem] leading-tight font-medium sm:text-[2.5rem]">
          {greeting(now)}
          {user?.first_name ? `, ${user.first_name}` : ""}.
        </h1>
      </header>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-10">
          {staff && (
            <section className="flex flex-col gap-3 rounded-lg border border-line bg-tide-soft/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="eyebrow">Lecturer portal</p>
                <p className="mt-1 text-sm text-ink-2">
                  {teachingQ.data
                    ? teachingQ.data.total
                      ? `You teach ${pluralize(teachingQ.data.total, "course")}. Upload materials and answer student questions there.`
                      : "Create your first course and upload materials there."
                    : "Manage your courses, uploads and student questions."}
                </p>
              </div>
              <ButtonLink to={STAFF_HOME} size="sm">
                Open portal <ArrowRight className="h-4 w-4" />
              </ButtonLink>
            </section>
          )}

          <section>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-xl">Your courses</h2>
              <Link to="/courses" className="text-sm text-tide hover:underline">
                Browse catalogue
              </Link>
            </div>
            {enrolledQ.isLoading ? (
              <SkeletonRows rows={3} />
            ) : enrolledQ.data?.items.length ? (
              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {enrolledQ.data.items.map((c) => (
                  <CourseRow key={c.id} course={c} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="Start by enrolling in your courses"
                action={
                  <ButtonLink to="/courses">
                    Find courses <ArrowRight className="h-4 w-4" />
                  </ButtonLink>
                }
              >
                Once you enroll, you can ask questions about the materials, generate study guides and take practice quizzes.
              </EmptyState>
            )}
          </section>

          {progress && (progress.quizzes_taken > 0 || progress.questions_asked > 0) && (
            <section>
              <h2 className="mb-4 text-xl">Your study</h2>
              <div className="grid grid-cols-3 gap-4 rounded-lg border border-line bg-surface p-5">
                <Stat label="Questions asked" value={progress.questions_asked} />
                <Stat label="Quizzes taken" value={progress.quizzes_taken} />
                <Stat
                  label="Average score"
                  value={progress.average_score_pct != null ? `${Math.round(progress.average_score_pct)}%` : "—"}
                />
              </div>
              {progress.recent_quizzes.length > 0 && (
                <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface">
                  {progress.recent_quizzes.map((q) => (
                    <li key={q.id}>
                      <Link to={`/quizzes/${q.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-paper/70">
                        <span className="font-mono text-xs text-tide">{q.course_code}</span>
                        <span className="min-w-0 flex-1 truncate">{q.material_title}</span>
                        <span className="font-mono text-xs text-muted">
                          {q.submitted ? `${q.score}/${q.total}` : "In progress"}
                        </span>
                        <span className="hidden w-20 text-right text-xs text-muted sm:block">{timeAgo(q.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        <aside>
          <h2 className="mb-3 text-xl">Announcements</h2>
          {feedQ.isLoading ? (
            <SkeletonRows rows={2} />
          ) : feedQ.data?.length ? (
            <AnnouncementList items={feedQ.data} showCourse />
          ) : (
            <p className="text-sm text-muted">Nothing new from your lecturers.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
