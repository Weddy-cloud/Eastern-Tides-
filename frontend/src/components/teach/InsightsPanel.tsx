import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getAnalytics } from "../../api/chat";
import type { AnalyticsData } from "../../types/chat";
import EmptyState from "../ui/EmptyState";
import { Select } from "../ui/Field";
import { SkeletonRows } from "../ui/Skeleton";

// Validated with the dataviz palette checker (lightness, chroma, CVD, contrast on #fff).
const ANSWERED = "#008c82";
const UNANSWERED = "#d4842c";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <p className="eyebrow">{label}</p>
      <p className="mt-1.5 font-serif text-3xl leading-none">{value}</p>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function DailyChart({ daily }: { daily: AnalyticsData["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 180;
  const pad = { top: 8, right: 4, bottom: 20, left: 28 };
  const max = Math.max(1, ...daily.map((d) => d.questions));
  const niceMax = max <= 5 ? 5 : Math.ceil(max / 5) * 5;
  const slot = (W - pad.left - pad.right) / daily.length;
  const barW = Math.max(2, slot - 2);
  const y = (v: number) => pad.top + (H - pad.top - pad.bottom) * (1 - v / niceMax);
  const ticks = [0, niceMax / 2, niceMax];
  const h = hover != null ? daily[hover] : null;

  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Questions per day, answered and unanswered">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={pad.left - 6} y={y(t) + 3} textAnchor="end" className="fill-muted font-mono text-[9px]">
              {t}
            </text>
          </g>
        ))}
        {daily.map((d, i) => {
          const x = pad.left + i * slot + (slot - barW) / 2;
          const answered = d.questions - d.unanswered;
          const yA = y(answered);
          const yTotal = y(d.questions);
          const r = Math.min(4, barW / 2);
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pad.left + i * slot} y={pad.top} width={slot} height={H - pad.top - pad.bottom} fill="transparent" />
              {answered > 0 && (
                <rect x={x} y={yA} width={barW} height={y(0) - yA} rx={d.unanswered ? 0 : r} fill={ANSWERED} opacity={hover == null || hover === i ? 1 : 0.45} />
              )}
              {d.unanswered > 0 && (
                <rect
                  x={x}
                  y={yTotal}
                  width={barW}
                  height={Math.max(0, yA - yTotal - (answered > 0 ? 2 : 0))}
                  rx={r}
                  fill={UNANSWERED}
                  opacity={hover == null || hover === i ? 1 : 0.45}
                />
              )}
              {(i === 0 || i === daily.length - 1 || i === Math.floor(daily.length / 2)) && (
                <text x={x + barW / 2} y={H - 6} textAnchor="middle" className="fill-muted font-mono text-[9px]">
                  {fmt(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {h && hover != null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-lg"
          style={{ left: `${((pad.left + hover * slot + slot / 2) / W) * 100}%`, transform: "translateX(-50%)" }}
        >
          <p className="font-medium text-ink">{fmt(h.date)}</p>
          <p className="mt-1 flex items-center gap-1.5 text-ink-2">
            <span className="h-2 w-2 rounded-sm" style={{ background: ANSWERED }} /> Answered {h.questions - h.unanswered}
          </p>
          <p className="flex items-center gap-1.5 text-ink-2">
            <span className="h-2 w-2 rounded-sm" style={{ background: UNANSWERED }} /> Unanswered {h.unanswered}
          </p>
        </div>
      )}
    </div>
  );
}

export default function InsightsPanel({ courseId }: { courseId: string }) {
  const [days, setDays] = useState(30);
  const { data, isLoading } = useQuery({
    queryKey: ["analytics", courseId, days],
    queryFn: () => getAnalytics(courseId, days),
  });

  if (isLoading) return <SkeletonRows rows={5} />;
  if (!data) return null;

  if (data.total_questions === 0) {
    return (
      <EmptyState title="No questions yet">
        Once students start asking, you'll see what they struggle with, which materials they rely on, and where the
        assistant falls short.
      </EmptyState>
    );
  }

  const answerRate = Math.round(((data.total_questions - data.unanswered_count) / data.total_questions) * 100);
  const rated = data.positive_feedback + data.negative_feedback;
  const satisfaction = rated ? Math.round((data.positive_feedback / rated) * 100) : null;
  const maxCites = data.material_usage[0]?.citation_count ?? 1;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Questions" value={data.total_questions.toLocaleString()} hint={`${data.active_students} active students (${days}d)`} />
        <Stat label="Answered from materials" value={`${answerRate}%`} hint={`${data.unanswered_count} couldn't be answered`} />
        <Stat
          label="Rated helpful"
          value={satisfaction != null ? `${satisfaction}%` : "—"}
          hint={rated ? `${rated} ratings` : "No ratings yet"}
        />
        <Stat label="Needs your review" value={data.open_review_count} hint={`${data.faq_hits} answered by your FAQs`} />
      </div>

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-sans text-sm font-semibold">Questions per day</h3>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-3 text-xs text-ink-2">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: ANSWERED }} /> Answered
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: UNANSWERED }} /> Unanswered
              </span>
            </span>
            <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-8 w-auto text-xs" aria-label="Range">
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </Select>
          </div>
        </div>
        <DailyChart daily={data.daily} />
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">View as table</summary>
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="text-ink-2">
                <th className="py-1 font-medium">Date</th>
                <th className="py-1 font-medium">Questions</th>
                <th className="py-1 font-medium">Unanswered</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {data.daily.filter((d) => d.questions).map((d) => (
                <tr key={d.date} className="border-t border-line">
                  <td className="py-1">{d.date}</td>
                  <td className="py-1">{d.questions}</td>
                  <td className="py-1">{d.unanswered}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h3 className="mb-3 font-sans text-sm font-semibold">Most asked</h3>
          <ol className="divide-y divide-line rounded-lg border border-line bg-surface">
            {data.top_topics.slice(0, 10).map((t, i) => (
              <li key={i} className="flex items-baseline gap-3 px-4 py-2.5 text-sm">
                <span className="font-mono text-xs text-muted">{t.count}×</span>
                <span className="min-w-0 flex-1 text-ink-2">{t.topic}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h3 className="mb-3 font-sans text-sm font-semibold">Most cited materials</h3>
          {data.material_usage.length === 0 ? (
            <p className="text-sm text-muted">No citations yet.</p>
          ) : (
            <ul className="space-y-3 rounded-lg border border-line bg-surface p-4">
              {data.material_usage.map((m) => (
                <li key={m.material_id}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate text-ink-2">{m.material_title}</span>
                    <span className="shrink-0 font-mono text-xs text-muted">{m.citation_count}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-ink/[0.05]">
                    <div className="h-full rounded-full" style={{ width: `${(m.citation_count / maxCites) * 100}%`, background: ANSWERED }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
