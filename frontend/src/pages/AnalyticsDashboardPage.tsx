import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  FileText,
  HelpCircle,
  MessageSquare,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getAnalytics } from "../api/chat";
import { getCourse } from "../api/courses";

export default function AnalyticsDashboardPage() {
  const { courseId } = useParams<{ courseId: string }>();

  const { data: course } = useQuery({
    queryKey: ["course", courseId],
    queryFn: () => getCourse(courseId!),
    enabled: !!courseId,
  });

  const { data: analytics, isLoading } = useQuery({
    queryKey: ["analytics", courseId],
    queryFn: () => getAnalytics(courseId!),
    enabled: !!courseId,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const answeredRate =
    analytics && analytics.total_questions > 0
      ? Math.round(
          ((analytics.total_questions - analytics.unanswered_count) /
            analytics.total_questions) *
            100,
        )
      : 0;

  const satisfactionRate =
    analytics &&
    analytics.positive_feedback + analytics.negative_feedback > 0
      ? Math.round(
          (analytics.positive_feedback /
            (analytics.positive_feedback + analytics.negative_feedback)) *
            100,
        )
      : 0;

  return (
    <div>
      <Link
        to={`/admin/courses/${courseId}`}
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to course management
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
        {course && (
          <p className="mt-1 text-gray-600">
            {course.code} &mdash; {course.title}
          </p>
        )}
      </div>

      {analytics && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<MessageSquare className="h-5 w-5 text-primary" />}
              label="Total Questions"
              value={analytics.total_questions}
            />
            <StatCard
              icon={<HelpCircle className="h-5 w-5 text-amber-500" />}
              label="Unanswered"
              value={analytics.unanswered_count}
              subtitle={
                analytics.total_questions > 0
                  ? `${100 - answeredRate}% of total`
                  : undefined
              }
            />
            <StatCard
              icon={<ThumbsUp className="h-5 w-5 text-green-500" />}
              label="Positive Feedback"
              value={analytics.positive_feedback}
            />
            <StatCard
              icon={<ThumbsDown className="h-5 w-5 text-red-500" />}
              label="Negative Feedback"
              value={analytics.negative_feedback}
            />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-gray-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-500">
                  Answer Rate
                </span>
                <span className="text-2xl font-bold text-gray-900">
                  {answeredRate}%
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${answeredRate}%` }}
                />
              </div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-500">
                  Satisfaction Rate
                </span>
                <span className="text-2xl font-bold text-gray-900">
                  {satisfactionRate}%
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-green-500 transition-all"
                  style={{ width: `${satisfactionRate}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
                <BarChart3 className="h-5 w-5 text-primary" />
                Most-Asked Questions
              </h2>
              {analytics.top_topics.length === 0 ? (
                <p className="mt-4 text-sm text-gray-400">
                  No questions have been asked yet.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {analytics.top_topics.map((topic, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-3"
                    >
                      <p className="line-clamp-1 text-sm text-gray-700">
                        {topic.topic}
                      </p>
                      <span className="ml-3 shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                        {topic.count}x
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
                <FileText className="h-5 w-5 text-primary" />
                Material Usage
              </h2>
              {analytics.material_usage.length === 0 ? (
                <p className="mt-4 text-sm text-gray-400">
                  No materials have been cited yet.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {analytics.material_usage.map((material) => {
                    const maxCitations = analytics.material_usage[0].citation_count;
                    const widthPct = Math.round(
                      (material.citation_count / maxCitations) * 100,
                    );
                    return (
                      <div
                        key={material.material_id}
                        className="rounded-lg border border-gray-200 bg-white px-4 py-3"
                      >
                        <div className="flex items-center justify-between">
                          <p className="line-clamp-1 text-sm font-medium text-gray-700">
                            {material.material_title}
                          </p>
                          <span className="ml-3 shrink-0 text-sm text-gray-500">
                            {material.citation_count} citations
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                          <div
                            className="h-full rounded-full bg-secondary"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  subtitle,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  subtitle?: string;
}) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex items-center gap-3">
        {icon}
        <span className="text-sm font-medium text-gray-500">{label}</span>
      </div>
      <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
      {subtitle && <p className="mt-1 text-xs text-gray-400">{subtitle}</p>}
    </div>
  );
}
