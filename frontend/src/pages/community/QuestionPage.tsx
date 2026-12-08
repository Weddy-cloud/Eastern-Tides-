import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Lock, LockOpen, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, errorMessage } from "../../api/client";
import {
  acceptAnswer,
  closeQuestion,
  deleteAnswer,
  deleteQuestion,
  editAnswer,
  editQuestion,
  getQuestion,
  postAnswer,
  voteAnswer,
  voteQuestion,
} from "../../api/discussions";
import AuthorLine from "../../components/community/AuthorLine";
import MarkdownEditor from "../../components/community/MarkdownEditor";

import TagInput, { TagChip } from "../../components/community/TagInput";
import VoteControl from "../../components/community/VoteControl";
import { CourseCode } from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Input, Textarea } from "../../components/ui/Field";
import Markdown from "../../components/ui/Markdown";
import ListenButton from "../../components/voice/ListenButton";
import PageHeader from "../../components/ui/PageHeader";
import { PageSpinner } from "../../components/ui/Spinner";

import { cn, pluralize, timeAgo } from "../../lib/utils";
import type { Answer, QuestionDetail } from "../../types/discussion";
import NotFoundPage from "../NotFoundPage";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";
import { useCommunityBase } from "../../hooks/useCommunityBase";
import { isStaffAuthor } from "../../lib/community";

function ActionLink({ onClick, children, danger }: { onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("inline-flex items-center gap-1 text-xs text-muted transition-colors", danger ? "hover:text-bad" : "hover:text-ink")}
    >
      {children}
    </button>
  );
}

function QuestionEditor({ q, onDone }: { q: QuestionDetail; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(q.title);
  const [body, setBody] = useState(q.body);
  const [tags, setTags] = useState(q.tags);
  const save = useMutation({
    mutationFn: () => editQuestion(q.id, { title: title.trim(), body: body.trim(), tags }),
    onSuccess: (data) => {
      qc.setQueryData(["question", q.id], data);
      qc.invalidateQueries({ queryKey: ["questions"] });
      toast.success("Question updated.");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="space-y-4">
      <Field label="Title">{(id) => <Input id={id} value={title} maxLength={180} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <MarkdownEditor label="Question details" value={body} onChange={setBody} rows={10} />
      <Field label="Tags">{(id) => <TagInput id={id} value={tags} onChange={setTags} />}</Field>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => save.mutate()} loading={save.isPending} disabled={title.trim().length < 10 || body.trim().length < 20}>
          Save edits
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function AnswerItem({ a, q }: { a: Answer; q: QuestionDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(a.body);
  const staff = isStaffAuthor(a.author);
  const refresh = () => qc.invalidateQueries({ queryKey: ["question", q.id] });

  const accept = useMutation({
    mutationFn: () => acceptAnswer(a.id),
    onSuccess: (data) => {
      qc.setQueryData(["question", q.id], data);
      qc.invalidateQueries({ queryKey: ["questions"] });
      toast.success(a.is_accepted ? "Answer un-accepted." : "Marked as the accepted answer.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const save = useMutation({
    mutationFn: () => editAnswer(a.id, body.trim()),
    onSuccess: () => {
      refresh();
      setEditing(false);
      toast.success("Answer updated.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => deleteAnswer(a.id),
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: ["questions"] });
      toast.success("Answer deleted.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <article
      id={`answer-${a.id}`}
      className={cn(
        "flex scroll-mt-24 gap-4 border-b border-line py-6 last:border-b-0",
        a.is_accepted && "-mx-4 rounded-md border-b-0 bg-ok-soft/40 px-4 ring-1 ring-ok/30",
      )}
    >
      <div className="flex flex-col items-center gap-2">
        <VoteControl
          key={`${a.id}-${a.score}-${a.my_vote}`}
          score={a.score}
          myVote={a.my_vote}
          onVote={(v) => voteAnswer(a.id, v)}
          disabledReason={a.is_mine ? "You can't vote on your own answer." : undefined}
        />
        {q.can_accept ? (
          <button
            type="button"
            onClick={() => accept.mutate()}
            disabled={accept.isPending}
            title={a.is_accepted ? "Un-accept this answer" : "Accept this answer: it solved the problem"}
            aria-label={a.is_accepted ? "Un-accept answer" : "Accept answer"}
            aria-pressed={a.is_accepted}
            className={cn(
              "mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors",
              a.is_accepted ? "border-ok bg-ok text-on-accent" : "border-line-strong text-muted hover:border-ok hover:text-ok",
            )}
          >
            <Check className="h-4 w-4" strokeWidth={2.5} />
          </button>
        ) : (
          a.is_accepted && (
            <span title="Accepted answer" className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full bg-ok text-on-accent">
              <Check className="h-4 w-4" strokeWidth={2.5} />
            </span>
          )
        )}
      </div>

      <div className="min-w-0 flex-1">
        {a.is_accepted && <p className="eyebrow mb-2 !text-ok">Accepted answer</p>}
        {editing ? (
          <div className="space-y-3">
            <MarkdownEditor label="Edit answer" value={body} onChange={setBody} rows={8} autoFocus />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => save.mutate()} loading={save.isPending} disabled={body.trim().length < 15}>
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setBody(a.body);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className={cn(staff && "border-l-2 border-tide pl-4")}>
            <Markdown text={a.body} />
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            {!editing && <ListenButton id={`answer-${a.id}`} text={a.body} className="-ml-2" />}
            {a.can_edit && !editing && (
              <>
                <ActionLink onClick={() => setEditing(true)}>
                  <Pencil className="h-3 w-3" /> Edit
                </ActionLink>
                <ActionLink
                  danger
                  onClick={async () => {
                    if (await confirm({ title: "Delete this answer?", body: "This can't be undone.", confirmLabel: "Delete", danger: true }))
                      remove.mutate();
                  }}
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </ActionLink>
              </>
            )}
          </div>
          <AuthorLine
            author={a.author}
            verb="answered"
            at={a.created_at}
            edited={a.edited_at}
            mine={a.is_mine}
            className={cn("rounded-md px-2.5 py-1.5", staff ? "bg-tide-soft/60" : "bg-paper")}
          />
        </div>
      </div>
    </article>
  );
}

function AnswerForm({ q }: { q: QuestionDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [body, setBody] = useState("");
  const post = useMutation({
    mutationFn: () => postAnswer(q.id, body.trim()),
    onSuccess: (a) => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["question", q.id] });
      qc.invalidateQueries({ queryKey: ["questions"] });
      toast.success("Answer posted.");
      requestAnimationFrame(() => document.getElementById(`answer-${a.id}`)?.scrollIntoView({ behavior: "smooth" }));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (q.is_closed) {
    return (
      <p className="rounded-md border border-line bg-paper px-4 py-3 text-sm text-muted">
        <Lock className="mr-1 inline h-3.5 w-3.5" /> This question is closed, so it can't take new answers.
      </p>
    );
  }
  return (
    <section>
      <h2 className="mb-1 text-xl">Your answer</h2>
      <p className="mb-3 text-sm text-muted">
        {q.is_mine
          ? "Worked it out yourself? Share the solution so others can learn from it."
          : "Explain the reasoning, not just the result. Point to the lecture or page if you can."}
      </p>
      <MarkdownEditor label="Your answer" value={body} onChange={setBody} rows={8} placeholder="Write your answer…" />
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={() => post.mutate()} loading={post.isPending} disabled={body.trim().length < 15}>
          Post your answer
        </Button>
        {body.trim().length > 0 && body.trim().length < 15 && <span className="text-xs text-muted">At least 15 characters.</span>}
      </div>
    </section>
  );
}

function CloseDialog({ q, open, onClose }: { q: QuestionDetail; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const close = useMutation({
    mutationFn: () => closeQuestion(q.id, true, reason),
    onSuccess: (data) => {
      qc.setQueryData(["question", q.id], data);
      qc.invalidateQueries({ queryKey: ["questions"] });
      toast.success("Question closed.");
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Close this question?"
      description="Closed questions stay visible and votable, but can't take new answers."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => close.mutate()} loading={close.isPending}>
            Close question
          </Button>
        </>
      }
    >
      <Field label="Reason" hint="Shown to everyone, e.g. 'Duplicate of …' or 'Asks for a graded assignment solution'.">
        {(id) => <Textarea id={id} rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </Dialog>
  );
}

export default function QuestionPage() {
  const { questionId = "" } = useParams();
  const base = useCommunityBase();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);

  const { data: q, isLoading, error } = useQuery({ queryKey: ["question", questionId], queryFn: () => getQuestion(questionId) });
  useDocumentTitle(q?.title);

  // Deep links from notifications point at a specific answer (#answer-<id>).
  useEffect(() => {
    if (q && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [q?.id, hash]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = useMutation({
    mutationFn: () => deleteQuestion(questionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["questions"] });
      qc.invalidateQueries({ queryKey: ["discussion-stats"] });
      toast.success("Question deleted.");
      navigate(base, { replace: true });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const reopen = useMutation({
    mutationFn: () => closeQuestion(questionId, false),
    onSuccess: (data) => {
      qc.setQueryData(["question", questionId], data);
      toast.success("Question reopened.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <PageSpinner />;
  if (!q) return error instanceof ApiError && error.status !== 404 ? <p className="text-sm text-bad">{errorMessage(error)}</p> : <NotFoundPage embedded />;

  return (
    <div className="max-w-4xl">
      <PageHeader
        back={{ to: base, label: "Community" }}
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {q.course_code && q.course_id ? (
              <Link to={`/courses/${q.course_id}?tab=discussions`} className="hover:underline">
                <CourseCode code={q.course_code} />
              </Link>
            ) : (
              <span>General</span>
            )}
            <span>Asked {timeAgo(q.created_at)}</span>
            <span>Active {timeAgo(q.last_activity_at)}</span>
            <span>Viewed {pluralize(q.view_count, "time")}</span>
          </span>
        }
        title={
          <>
            {q.is_closed && <Lock className="mr-2 inline h-5 w-5 -translate-y-0.5 text-muted" />}
            {q.title}
          </>
        }
      />

      {q.is_closed && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          <span>
            <strong className="font-medium">Closed.</strong> {q.close_reason || "This question no longer accepts answers."}
          </span>
          {q.can_moderate && (
            <Button size="sm" variant="secondary" onClick={() => reopen.mutate()} loading={reopen.isPending}>
              <LockOpen className="h-3.5 w-3.5" /> Reopen
            </Button>
          )}
        </div>
      )}

      <article className="flex gap-4 border-b border-line pb-6">
        <VoteControl
          key={`${q.id}-${q.score}-${q.my_vote}`}
          score={q.score}
          myVote={q.my_vote}
          onVote={(v) => voteQuestion(q.id, v)}
          disabledReason={q.is_mine ? "You can't vote on your own question." : undefined}
        />
        <div className="min-w-0 flex-1">
          {editing ? (
            <QuestionEditor q={q} onDone={() => setEditing(false)} />
          ) : (
            <>
              <Markdown text={q.body} />
              <ListenButton id={`question-${q.id}`} text={`${q.title}\n\n${q.body}`} label="Listen" className="-ml-2 mt-2" />
              {q.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {q.tags.map((t) => (
                    <Link key={t} to={`${base}?tagged=${encodeURIComponent(t)}`}>
                      <TagChip tag={t} />
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              {q.can_edit && !editing && (
                <ActionLink onClick={() => setEditing(true)}>
                  <Pencil className="h-3 w-3" /> Edit
                </ActionLink>
              )}
              {q.can_moderate && !q.is_closed && (
                <ActionLink onClick={() => setClosing(true)}>
                  <Lock className="h-3 w-3" /> Close
                </ActionLink>
              )}
              {q.can_edit && (
                <ActionLink
                  danger
                  onClick={async () => {
                    if (
                      await confirm({
                        title: "Delete this question?",
                        body: q.answer_count ? "Its answers are deleted too. This can't be undone." : "This can't be undone.",
                        confirmLabel: "Delete",
                        danger: true,
                      })
                    )
                      remove.mutate();
                  }}
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </ActionLink>
              )}
            </div>
            <AuthorLine author={q.author} verb="asked" at={q.created_at} edited={q.edited_at} mine={q.is_mine} className="rounded-md bg-tide-soft/40 px-2.5 py-1.5" />
          </div>
        </div>
      </article>

      <section className="mt-8">
        <h2 className="text-xl">{q.answers.length ? pluralize(q.answers.length, "answer") : "No answers yet"}</h2>
        {q.answers.length === 0 && (
          <p className="mt-1 text-sm text-muted">
            {q.is_mine ? "You'll get a notification when someone answers." : "Know the answer? Help a classmate out."}
          </p>
        )}
        <div className="mt-2">
          {q.answers.map((a) => (
            <AnswerItem key={a.id} a={a} q={q} />
          ))}
        </div>
      </section>

      <div className="mt-8 border-t border-line pt-8">
        <AnswerForm q={q} />
      </div>

      <CloseDialog key={String(closing)} q={q} open={closing} onClose={() => setClosing(false)} />
    </div>
  );
}
