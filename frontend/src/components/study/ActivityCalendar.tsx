import { activityLevel, calendarWeeks, parseDay } from "../../lib/activity";
import { cn, pluralize } from "../../lib/utils";
import type { ActivityDay } from "../../types/study";

// The validated "answered" data colour (see memory.md, design system); brand tide fails as a data fill.
const LEVEL_STYLES = [
  "bg-ink/[0.06]",
  "bg-[#008c82]/25",
  "bg-[#008c82]/50",
  "bg-[#008c82]/75",
  "bg-[#008c82]",
] as const;

const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];

function describe(day: ActivityDay): string {
  const date = parseDay(day.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const parts = [
    day.questions ? pluralize(day.questions, "question") : null,
    day.quizzes ? pluralize(day.quizzes, "quiz", "quizzes") : null,
  ].filter(Boolean);
  return `${date}: ${parts.length ? parts.join(", ") : "no activity"}`;
}

export default function ActivityCalendar({ days }: { days: ActivityDay[] }) {
  const weeks = calendarWeeks(days);
  const monthLabels = weeks.map((week, i) => {
    const first = week.find(Boolean);
    if (!first) return "";
    const month = parseDay(first.date).getMonth();
    const prev = i > 0 ? weeks[i - 1].find(Boolean) : null;
    return !prev || parseDay(prev.date).getMonth() !== month
      ? parseDay(first.date).toLocaleDateString(undefined, { month: "short" })
      : "";
  });
  const total = days.reduce((n, d) => n + d.questions + d.quizzes, 0);

  return (
    <figure>
      <div className="overflow-x-auto scrollbar-none">
        <div
          className="inline-grid gap-[3px]"
          style={{ gridTemplateColumns: `1.75rem repeat(${weeks.length}, 0.75rem)` }}
          role="img"
          aria-label={`Study activity over the last ${weeks.length} weeks: ${pluralize(total, "question or quiz", "questions and quizzes")}.`}
        >
          <span />
          {monthLabels.map((label, i) => (
            <span key={i} className="h-4 overflow-visible font-mono text-[0.625rem] whitespace-nowrap text-muted">
              {label}
            </span>
          ))}
          {ROW_LABELS.map((label, row) => (
            <div key={row} className="contents">
              <span className="pr-1 text-right font-mono text-[0.5625rem] leading-3 text-muted">{label}</span>
              {weeks.map((week, col) => {
                const day = week[row];
                if (!day) return <span key={col} className="h-3 w-3" />;
                return (
                  <span
                    key={col}
                    title={describe(day)}
                    className={cn("h-3 w-3 rounded-[2px]", LEVEL_STYLES[activityLevel(day.questions + day.quizzes)])}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 flex items-center justify-end gap-1.5 text-[0.6875rem] text-muted">
        Less
        {LEVEL_STYLES.map((style) => (
          <span key={style} className={cn("h-2.5 w-2.5 rounded-[2px]", style)} aria-hidden />
        ))}
        More
      </figcaption>
    </figure>
  );
}
