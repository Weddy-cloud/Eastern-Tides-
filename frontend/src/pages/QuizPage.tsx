import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { errorMessage } from "../api/client";
import { getQuiz, submitQuiz } from "../api/study";

import Badge from "../components/ui/Badge";
import Button, { ButtonLink } from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import { PageSpinner } from "../components/ui/Spinner";

import { cn } from "../lib/utils";
import type { Quiz } from "../types/study";
import NotFoundPage from "./NotFoundPage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useToast } from "../hooks/useToast";
import { useOpenSource } from "../hooks/useOpenSource";

const LETTERS = ["A", "B", "C", "D"];

function verdict(pct: number) {
  if (pct >= 0.9) return "Excellent. You know this material.";
  if (pct >= 0.7) return "Solid. Review the ones you missed.";
  if (pct >= 0.5) return "Getting there. Re-read the cited pages and try again.";
  return "This material needs another pass. Start with the pages below.";
}

export default function QuizPage() {
  const { quizId = "" } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const open = useOpenSource();
  const [answers, setAnswers] = useState<(number | null)[]>([]);

  const { data: quiz, isLoading } = useQuery({ queryKey: ["quiz", quizId], queryFn: () => getQuiz(quizId) });
  useDocumentTitle(quiz ? `Quiz: ${quiz.material_title}` : null);

  const submit = useMutation({
    mutationFn: () => submitQuiz(quizId, quiz!.questions.map((_, i) => answers[i] ?? null)),
    onSuccess: (graded: Quiz) => {
      qc.setQueryData(["quiz", quizId], graded);
      qc.invalidateQueries({ queryKey: ["progress"] });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <PageSpinner />;
  if (!quiz) return <NotFoundPage embedded />;

  const answered = quiz.questions.filter((_, i) => answers[i] != null).length;
  const pct = quiz.score != null ? quiz.score / quiz.total : 0;

  return (
    <div className="max-w-3xl">
      <PageHeader
        back={{ to: `/courses/${quiz.course_id}`, label: "Back to course" }}
        eyebrow={`Practice quiz · ${quiz.difficulty}`}
        title={quiz.material_title}
      />

      {quiz.submitted && (
        <section className="mb-8 rounded-lg border border-line bg-surface p-6">
          <p className="eyebrow">Your score</p>
          <p className="mt-1 font-serif text-5xl">
            {quiz.score}
            <span className="text-2xl text-muted">/{quiz.total}</span>
          </p>
          <p className="mt-2 text-sm text-ink-2">{verdict(pct)}</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
            <div className="h-full bg-tide" style={{ width: `${Math.round(pct * 100)}%` }} />
          </div>
          <div className="mt-5 flex gap-2">
            <ButtonLink to={`/courses/${quiz.course_id}`} variant="secondary" size="sm">
              Back to course
            </ButtonLink>
          </div>
        </section>
      )}

      <ol className="space-y-5">
        {quiz.questions.map((q, i) => {
          const selected = quiz.submitted ? q.selected_index : answers[i];
          return (
            <li key={i} className="rounded-lg border border-line bg-surface p-5">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] leading-relaxed font-medium">{q.question}</p>
                  <div className="mt-4 space-y-2" role="radiogroup" aria-label={`Question ${i + 1}`}>
                    {q.options.map((opt, j) => {
                      const isSelected = selected === j;
                      const isAnswer = quiz.submitted && q.answer_index === j;
                      const isWrongPick = quiz.submitted && isSelected && !isAnswer;
                      return (
                        <button
                          key={j}
                          role="radio"
                          aria-checked={isSelected}
                          disabled={quiz.submitted}
                          onClick={() =>
                            setAnswers((prev) => {
                              const next = [...prev];
                              next[i] = j;
                              return next;
                            })
                          }
                          className={cn(
                            "flex w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left text-sm transition-colors",
                            !quiz.submitted && (isSelected ? "border-tide bg-tide-soft" : "border-line hover:border-line-strong"),
                            isAnswer && "border-ok/40 bg-ok-soft",
                            isWrongPick && "border-bad/40 bg-bad-soft",
                            quiz.submitted && !isAnswer && !isWrongPick && "border-line opacity-70",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-sm font-mono text-[0.6875rem]",
                              isSelected && !quiz.submitted ? "bg-tide text-on-accent" : "bg-ink/[0.06] text-ink-2",
                            )}
                          >
                            {isAnswer ? <Check className="h-3 w-3 text-ok" /> : isWrongPick ? <X className="h-3 w-3 text-bad" /> : LETTERS[j]}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {quiz.submitted && (
                    <div className="mt-4 border-t border-line pt-3 text-sm text-ink-2">
                      <div className="mb-1 flex items-center gap-2">
                        {q.correct ? <Badge tone="ok">Correct</Badge> : <Badge tone="bad">{q.selected_index == null ? "Skipped" : "Incorrect"}</Badge>}
                        {q.page && (
                          <button
                            onClick={() => open({ url: quiz.file_url, page: q.page, title: quiz.material_title })}
                            className="font-mono text-[0.6875rem] text-sun-ink hover:underline"
                          >
                            See page {q.page}
                          </button>
                        )}
                      </div>
                      {q.explanation}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {!quiz.submitted && (
        <div className="sticky bottom-0 mt-6 flex items-center justify-between gap-4 border-t border-line bg-paper/95 py-4 backdrop-blur">
          <span className="font-mono text-xs text-muted">
            {answered}/{quiz.total} answered
          </span>
          <Button onClick={() => submit.mutate()} loading={submit.isPending} disabled={answered === 0}>
            Submit answers
          </Button>
        </div>
      )}
    </div>
  );
}
