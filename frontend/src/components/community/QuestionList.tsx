import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CheckCircle2, GraduationCap, Lock, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { getQuestions } from "../../api/discussions";
import { useDebounced } from "../../hooks/useDebounced";
import { cn, pluralize, timeAgo } from "../../lib/utils";
import type { DiscussionSort, QuestionSummary } from "../../types/discussion";
import { CourseCode } from "../ui/Badge";
import EmptyState from "../ui/EmptyState";
import Pagination from "../ui/Pagination";
import { SkeletonRows } from "../ui/Skeleton";
import { TagChip } from "./TagInput";

/** Community pages live under /community, or /lecturer/community inside the lecturer portal. */
export function useCommunityBase() {
  const { pathname } = useLocation();
  return pathname.startsWith("/lecturer") ? "/lecturer/community" : "/community";
}

const SORTS: { id: DiscussionSort; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "newest", label: "Newest" },
  { id: "votes", label: "Top" },
  { id: "unanswered", label: "Unanswered" },
];

function Stat({ value, label, tone }: { value: number; label: string; tone?: "accepted" | "answered" }) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs sm:justify-end",
        tone === "accepted" && "bg-ok text-white",
        tone === "answered" && "border border-ok text-ok",
        !tone && "text-muted",
      )}
    >
      {tone === "accepted" && <CheckCircle2 className="h-3 w-3" />}
      <span className="font-mono font-medium">{value}</span> {label}
    </div>
  );
}

export function QuestionRow({
  q,
  base,
  showCourse,
  onTag,
}: {
  q: QuestionSummary;
  base: string;
  showCourse: boolean;
  onTag: (t: string) => void;
}) {
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:gap-5">
      <div className="flex shrink-0 flex-row gap-2 sm:w-24 sm:flex-col sm:items-end sm:gap-1">
        <Stat value={q.score} label={Math.abs(q.score) === 1 ? "vote" : "votes"} />
        <Stat
          value={q.answer_count}
          label={q.answer_count === 1 ? "answer" : "answers"}
          tone={q.has_accepted ? "accepted" : q.answer_count > 0 ? "answered" : undefined}
        />
        <Stat value={q.view_count} label={q.view_count === 1 ? "view" : "views"} />
      </div>
      <div className="min-w-0 flex-1">
        <Link to={`${base}/questions/${q.id}`} className="group block">
          <h3 className="font-sans text-[0.9375rem] font-medium leading-snug text-tide group-hover:text-tide-hover group-hover:underline">
            {q.is_closed && <Lock className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-muted" />}
            {q.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-sm text-muted">{q.excerpt}</p>
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {showCourse && q.course_code && <CourseCode code={q.course_code} className="mr-1" />}
            {q.tags.map((t) => (
              <TagChip key={t} tag={t} onClick={() => onTag(t)} />
            ))}
            {q.has_staff_answer && (
              <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-tide">
                <GraduationCap className="h-3 w-3" /> Lecturer answered
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            <span className="text-ink-2">{q.author.name}</span>
            {q.is_mine && " (you)"} · asked {timeAgo(q.created_at)}
            {q.last_activity_at !== q.created_at && <> · active {timeAgo(q.last_activity_at)}</>}
          </p>
        </div>
      </div>
    </li>
  );
}

/**
 * Filterable, paginated question list. Filters live in the URL (?q, ?sort, ?tagged, ?page, ?mine)
 * so the list survives navigating to a question and back.
 */
export default function QuestionList({
  courseId,
  defaultSort = "active",
  emptyAction,
}: {
  courseId?: string;
  defaultSort?: DiscussionSort;
  emptyAction?: React.ReactNode;
}) {
  const base = useCommunityBase();
  const [params, setParams] = useSearchParams();
  const sort = (SORTS.find((s) => s.id === params.get("sort"))?.id ?? defaultSort) as DiscussionSort;
  const tag = params.get("tagged") ?? "";
  const mine = params.get("mine") === "1";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const debounced = useDebounced(search.trim(), 350);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    setParams(next, { replace: true });
  };

  // Mirror the debounced search box into ?q (the URL is external state, so an effect is right here).
  useEffect(() => {
    setParams(
      (prev) => {
        if ((prev.get("q") ?? "") === debounced) return prev;
        const next = new URLSearchParams(prev);
        if (debounced) next.set("q", debounced);
        else next.delete("q");
        next.delete("page");
        return next;
      },
      { replace: true },
    );
  }, [debounced, setParams]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["questions", { courseId, sort, tag, mine, page, q: debounced }],
    queryFn: () => getQuestions({ course_id: courseId, sort, tag, mine, page, search: debounced, limit: 20 }),
    placeholderData: keepPreviousData,
  });

  const filtered = !!(tag || mine || debounced || sort === "unanswered");

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative lg:w-80">
          <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions"
            aria-label="Search questions"
            className="h-9 w-full rounded-md border border-line-strong bg-surface pr-3 pl-8 text-sm focus:border-tide focus:outline-none focus:ring-2 focus:ring-tide/15"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-md border border-line-strong" role="tablist" aria-label="Sort">
            {SORTS.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={sort === s.id}
                onClick={() => update({ sort: s.id === defaultSort ? null : s.id })}
                className={cn(
                  "border-r border-line-strong px-3 py-1.5 text-xs last:border-r-0 transition-colors",
                  sort === s.id ? "bg-ink text-paper" : "bg-surface text-ink-2 hover:bg-paper",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => update({ mine: mine ? null : "1" })}
            aria-pressed={mine}
            className={cn(
              "rounded-md border px-3 py-1.5 text-xs transition-colors",
              mine ? "border-tide bg-tide-soft text-tide-ink" : "border-line-strong bg-surface text-ink-2 hover:bg-paper",
            )}
          >
            My questions
          </button>
        </div>
      </div>

      {tag && (
        <div className="mb-3 flex items-center gap-2 text-sm text-muted">
          Tagged <TagChip tag={tag} active />
          <button onClick={() => update({ tagged: null })} className="inline-flex items-center gap-0.5 text-xs hover:text-ink">
            <X className="h-3 w-3" /> clear
          </button>
        </div>
      )}

      {isLoading ? (
        <SkeletonRows rows={5} className="[&>div]:h-24" />
      ) : !data?.items.length ? (
        <EmptyState
          title={filtered ? "No questions match" : "No questions yet"}
          action={filtered ? undefined : emptyAction}
        >
          {filtered
            ? "Try a different search or filter."
            : "Be the first to ask. Classmates and lecturers can answer, and the best answers rise to the top."}
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted">{pluralize(data.total, "question")}</p>
          <ul
            className={cn(
              "divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface transition-opacity",
              isFetching && "opacity-70",
            )}
          >
            {data.items.map((q) => (
              <QuestionRow key={q.id} q={q} base={base} showCourse={!courseId} onTag={(t) => update({ tagged: t })} />
            ))}
          </ul>
          <Pagination
            page={page}
            totalPages={Math.ceil(data.total / data.limit)}
            onChange={(p) => update({ page: p > 1 ? String(p) : null })}
          />
        </>
      )}
    </div>
  );
}
