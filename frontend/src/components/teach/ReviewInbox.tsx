import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errorMessage } from "../../api/client";
import { getReviewInbox, resolveReview } from "../../api/community";
import { timeAgo } from "../../lib/utils";
import type { ReviewItem } from "../../types/community";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import { Textarea } from "../ui/Field";
import { SkeletonRows } from "../ui/Skeleton";
import { useToast } from "../../hooks/useToast";

function ReviewCard({ item, courseId }: { item: ReviewItem; courseId: string }) {
  const [answer, setAnswer] = useState("");
  const [publish, setPublish] = useState(true);
  const qc = useQueryClient();
  const toast = useToast();

  const resolve = useMutation({
    mutationFn: (withAnswer: boolean) =>
      resolveReview(courseId, {
        message_ids: item.message_ids,
        answer: withAnswer ? answer.trim() : undefined,
        publish_to_faq: withAnswer && publish,
        question: item.question,
      }),
    onSuccess: (res, withAnswer) => {
      qc.invalidateQueries({ queryKey: ["review", courseId] });
      qc.invalidateQueries({ queryKey: ["faqs", courseId] });
      toast.success(
        withAnswer
          ? `Answered. ${res.notified} ${res.notified === 1 ? "student" : "students"} notified${res.faq_id ? ", added to FAQ" : ""}.`
          : "Dismissed.",
      );
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <li className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {item.reason === "downvoted" ? <Badge tone="bad">Rated unhelpful</Badge> : <Badge tone="warn">Not in materials</Badge>}
        <span>
          Asked {item.count} {item.count === 1 ? "time" : "times"} · last {timeAgo(item.last_asked_at)}
        </span>
      </div>
      <p className="mt-2 font-serif text-lg leading-snug">{item.question}</p>

      {item.reason === "downvoted" && item.sample_answer && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-xs text-muted">What the assistant said</summary>
          <p className="mt-2 border-l-2 border-line pl-3 text-ink-2">{item.sample_answer}</p>
        </details>
      )}
      {item.feedback_comments.length > 0 && (
        <ul className="mt-2 space-y-1">
          {item.feedback_comments.map((c, i) => (
            <li key={i} className="text-sm text-ink-2 italic">“{c}”</li>
          ))}
        </ul>
      )}

      <Textarea
        className="mt-4"
        rows={3}
        value={answer}
        onChange={(e) => setAnswer(e.target.value.slice(0, 5000))}
        placeholder="Write the answer students should get…"
        aria-label="Your answer"
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-ink-2">
          <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="accent-tide" />
          Publish to course FAQ so the assistant can reuse it
        </label>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => resolve.mutate(false)} disabled={resolve.isPending}>
            Dismiss
          </Button>
          <Button size="sm" onClick={() => resolve.mutate(true)} disabled={!answer.trim()} loading={resolve.isPending}>
            Answer {item.count > 1 ? `${item.count} students` : "student"}
          </Button>
        </div>
      </div>
    </li>
  );
}

export default function ReviewInbox({ courseId }: { courseId: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["review", courseId], queryFn: () => getReviewInbox(courseId) });
  if (isLoading) return <SkeletonRows />;
  if (!data?.length) {
    return (
      <EmptyState title="Inbox zero">
        Questions the assistant couldn't answer from your materials, and answers students marked unhelpful, collect here.
      </EmptyState>
    );
  }
  return (
    <div className="max-w-3xl">
      <p className="mb-4 text-sm text-muted">
        Each answer notifies the students who asked. Published answers become verified FAQ entries the assistant uses
        for similar questions.
      </p>
      <ul className="space-y-4">
        {data.map((item) => (
          <ReviewCard key={item.key + item.message_ids[0]} item={item} courseId={courseId} />
        ))}
      </ul>
    </div>
  );
}
