import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ChevronDown } from "lucide-react";
import { getFaqs } from "../../api/community";
import EmptyState from "../ui/EmptyState";
import { SkeletonRows } from "../ui/Skeleton";

export default function FaqList({ courseId }: { courseId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["faqs", courseId], queryFn: () => getFaqs(courseId) });
  if (isLoading) return <SkeletonRows />;
  if (!data?.length) {
    return (
      <EmptyState title="No FAQs yet">
        When your lecturer answers a question the assistant couldn't, it's published here for everyone.
      </EmptyState>
    );
  }
  return (
    <div className="max-w-3xl">
      <p className="mb-4 flex items-center gap-1.5 text-sm text-muted">
        <BadgeCheck className="h-4 w-4 text-tide" /> Answered by your lecturers. The assistant uses these too.
      </p>
      <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
        {data.map((f) => (
          <details key={f.id} className="group">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 hover:bg-paper/60">
              <span className="font-medium">{f.question}</span>
              <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-5 pb-5 text-[0.9375rem] leading-relaxed whitespace-pre-wrap text-ink-2">
              {f.answer}
              {f.author_name && <p className="mt-3 text-xs text-muted">— {f.author_name}</p>}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
