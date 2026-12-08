import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { getCourses } from "../../api/courses";
import { askQuestion, getPopularTags, getSimilarQuestions } from "../../api/discussions";
import MarkdownEditor from "../../components/community/MarkdownEditor";

import TagInput from "../../components/community/TagInput";
import Button from "../../components/ui/Button";
import { Field, Input, Select } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";

import { useDebounced } from "../../hooks/useDebounced";
import { isStaff, useCurrentUser } from "../../hooks/useCurrentUser";
import { pluralize } from "../../lib/utils";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import { useCommunityBase } from "../../hooks/useCommunityBase";

const TITLE_MIN = 10;
const BODY_MIN = 20;

function SimilarQuestions({ title, courseId }: { title: string; courseId: string }) {
  const base = useCommunityBase();
  const q = useDebounced(title.trim(), 450);
  const { data } = useQuery({
    queryKey: ["similar-questions", q, courseId],
    queryFn: () => getSimilarQuestions(q, courseId || null),
    enabled: q.length >= TITLE_MIN,
    staleTime: 30_000,
  });
  if (!data?.length) return null;
  return (
    <div className="rounded-md border border-sun/40 bg-sun-soft/50 px-4 py-3">
      <p className="text-[0.8125rem] font-medium text-sun-ink">These may already answer your question</p>
      <ul className="mt-2 space-y-1.5">
        {data.map((s) => (
          <li key={s.id} className="flex items-start gap-2 text-sm">
            {s.has_accepted ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
            ) : (
              <span className="mt-0.5 inline-block w-3.5 shrink-0 text-center font-mono text-[0.6875rem] text-muted">{s.answer_count}</span>
            )}
            <Link to={`${base}/questions/${s.id}`} target="_blank" className="text-tide hover:underline">
              {s.title}
            </Link>
            <span className="ml-auto shrink-0 text-xs text-muted">{pluralize(s.answer_count, "answer")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AskQuestionPage() {
  useDocumentTitle("Ask a question");
  const base = useCommunityBase();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  const { data: user } = useCurrentUser();
  const staff = isStaff(user);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [courseId, setCourseId] = useState(params.get("course") ?? "");
  const [anonymous, setAnonymous] = useState(false);
  const [touched, setTouched] = useState(false);

  const courses = useQuery({
    queryKey: ["courses", staff ? "mine" : "enrolled", "ask"],
    queryFn: () => getCourses(staff ? { mine: true, limit: 100 } : { enrolled: true, limit: 100 }),
    enabled: !!user,
  });
  const tagsQ = useQuery({ queryKey: ["discussion-tags", courseId], queryFn: () => getPopularTags(courseId || undefined) });

  const titleError = title.trim().length < TITLE_MIN ? `At least ${TITLE_MIN} characters. Summarise the problem.` : null;
  const bodyError = body.trim().length < BODY_MIN ? `At least ${BODY_MIN} characters. Add the details.` : null;

  const submit = useMutation({
    mutationFn: () =>
      askQuestion({ title: title.trim(), body: body.trim(), tags, course_id: courseId || null, anonymous: !staff && anonymous }),
    onSuccess: (q) => {
      qc.invalidateQueries({ queryKey: ["questions"] });
      qc.invalidateQueries({ queryKey: ["discussion-stats"] });
      toast.success("Your question is live.");
      navigate(`${base}/questions/${q.id}`, { replace: true });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!titleError && !bodyError) submit.mutate();
  };

  return (
    <div>
      <PageHeader back={{ to: base, label: "Community" }} eyebrow="Community" title="Ask a question" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <form onSubmit={onSubmit} className="space-y-6">
          <Field
            label="Title"
            hint="Be specific, as if you were asking a classmate in person."
            error={touched ? titleError : null}
          >
            {(id) => (
              <Input
                id={id}
                value={title}
                maxLength={180}
                autoFocus
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Why does my LINQ query run twice when I call Count() and then ToList()?"
              />
            )}
          </Field>

          <SimilarQuestions title={title} courseId={courseId} />

          <div className="space-y-1.5">
            <p className="text-[0.8125rem] font-medium text-ink-2">Details</p>
            <MarkdownEditor
              label="Question details"
              value={body}
              onChange={setBody}
              rows={10}
              placeholder={"What are you trying to do? What did you try, and what happened?\nInclude code or the exact error message if there is one."}
            />
            {touched && bodyError && <p className="text-xs text-bad">{bodyError}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Course" hint="Lecturers of that course are notified.">
              {(id) => (
                <Select id={id} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  <option value="">General (not about one course)</option>
                  {courses.data?.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Tags" hint="Up to 5. Press Enter or comma to add.">
              {(id) => <TagInput id={id} value={tags} onChange={setTags} suggestions={tagsQ.data?.map((t) => t.tag)} />}
            </Field>
          </div>

          {!staff && (
            <label className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-tide"
              />
              <span>
                Post anonymously
                <span className="block text-xs text-muted">
                  Your name is hidden from everyone. You can still edit, accept answers and get notified.
                </span>
              </span>
            </label>
          )}

          <div className="flex items-center gap-2 border-t border-line pt-5">
            <Button type="submit" loading={submit.isPending}>
              Post your question
            </Button>
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
          </div>
        </form>

        <aside className="h-fit rounded-lg border border-line bg-surface p-5 text-sm lg:sticky lg:top-8">
          <p className="flex items-center gap-2 font-medium">
            <Lightbulb className="h-4 w-4 text-sun" /> Writing a good question
          </p>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-[0.8125rem] leading-relaxed text-ink-2">
            <li>Summarise the problem in the title.</li>
            <li>Say what you expected and what actually happened.</li>
            <li>Show what you've tried. Paste code in a code block, not a screenshot.</li>
            <li>Mention the week or material it relates to.</li>
            <li>Check the suggested questions first. Yours may already be answered.</li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
