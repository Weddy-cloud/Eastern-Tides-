import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileText, Loader2, RefreshCw, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError, errorMessage } from "../../api/client";
import { approveDraft, discardDraft, getDraft, regenerateDraft, saveDraft } from "../../api/content";

import ContentEditor from "../../components/teach/ContentEditor";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";

import EmptyState from "../../components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import { PageSpinner } from "../../components/ui/Spinner";

import { formatFileSize, pluralize } from "../../lib/utils";
import type { Draft } from "../../types/content";
import { MATERIAL_TYPE_LABELS, type MaterialType } from "../../types/material";
import NotFoundPage from "../NotFoundPage";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";
import { useOpenSource } from "../../hooks/useOpenSource";
import { contentProblems, fromEditable, toEditable, type EditableContent } from "../../lib/content";

interface Meta {
  title: string;
  type: MaterialType;
  week: string;
  description: string;
}

const metaOf = (d: Draft): Meta => ({
  title: d.title,
  type: d.type,
  week: d.week != null ? String(d.week) : "",
  description: d.description ?? "",
});

function Processing({ draft }: { draft: Draft }) {
  const { done, total } = draft.progress;
  const pct = total ? Math.round((done / total) * 100) : 5;
  return (
    <div className="rounded-lg border border-line bg-surface px-6 py-10 text-center">
      <Loader2 className="mx-auto h-6 w-6 animate-spin text-tide" />
      <p className="mt-3 font-serif text-lg">Organising your material…</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">
        We're extracting the text and arranging it into sections with summaries, key points and key terms. You can leave
        this page; the draft waits here for your review.
      </p>
      <div className="mx-auto mt-5 h-1.5 max-w-sm overflow-hidden rounded-full bg-ink/[0.06]">
        <div className="h-full bg-tide transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 font-mono text-xs text-muted">{total ? `${done} of ${total} parts done` : "Reading the PDF"}</p>
    </div>
  );
}

/** Editor for a draft that is ready for review. Mounted with a key so it starts from the server's copy. */
function Review({ draft }: { draft: Draft }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const openSource = useOpenSource();
  const [meta, setMeta] = useState<Meta>(() => metaOf(draft));
  const [content, setContent] = useState<EditableContent>(() => toEditable(draft.content!));
  const [dirty, setDirty] = useState(false);
  const problems = contentProblems(content);
  const manageUrl = `/lecturer/courses/${draft.course_id}?tab=materials`;

  // Warn before leaving with unsaved edits (the browser owns this prompt, so an effect is right).
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const payload = () => ({
    title: meta.title.trim() || draft.title,
    type: meta.type,
    week: meta.week === "" ? null : Number(meta.week),
    description: meta.description.trim(),
    content: fromEditable(content),
  });

  const save = useMutation({
    mutationFn: () => saveDraft(draft.id, payload()),
    onSuccess: (d) => {
      qc.setQueryData(["draft", draft.id], d);
      setDirty(false);
      toast.success("Draft saved.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const approve = useMutation({
    mutationFn: () => approveDraft(draft.id, payload()),
    onSuccess: (m) => {
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["drafts", draft.course_id] });
      qc.invalidateQueries({ queryKey: ["materials", draft.course_id] });
      qc.invalidateQueries({ queryKey: ["course", draft.course_id] });
      qc.invalidateQueries({ queryKey: ["course-outline", draft.course_id] });
      qc.invalidateQueries({ queryKey: ["lecturer-overview"] });
      toast.success(`"${m.title}" is published. Students can read it now, and the assistant is being updated.`);
      navigate(manageUrl);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const regenerate = useMutation({
    mutationFn: () => regenerateDraft(draft.id),
    onSuccess: (d) => {
      setDirty(false);
      qc.setQueryData(["draft", draft.id], d);
      toast.info("Regenerating. Your edits to the content were discarded.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const discard = useMutation({
    mutationFn: () => discardDraft(draft.id),
    onSuccess: () => {
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["drafts", draft.course_id] });
      toast.success("Draft discarded.");
      navigate(manageUrl);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onApprove = async () => {
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    if (
      await confirm({
        title: "Approve and publish?",
        body: `${pluralize(content.sections.length, "section")} will be saved to the course and become visible to students. The assistant will answer from this content.`,
        confirmLabel: "Approve & publish",
      })
    )
      approve.mutate();
  };

  const busy = save.isPending || approve.isPending || regenerate.isPending || discard.isPending;
  const setM = (patch: Partial<Meta>) => {
    setMeta((m) => ({ ...m, ...patch }));
    setDirty(true);
  };

  return (
    <div className="space-y-8">
      <div className="sticky top-14 z-30 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border lg:top-0">
        <p className="flex items-center gap-2 text-sm">
          <Badge tone="sun">Pending review</Badge>
          <span className="text-muted">
            {pluralize(content.sections.length, "section")}
            {dirty && " · unsaved changes"}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="hover:text-bad"
            disabled={busy}
            onClick={async () => {
              if (await confirm({ title: "Discard this upload?", body: "The PDF and the generated content are deleted. Nothing was published.", confirmLabel: "Discard", danger: true }))
                discard.mutate();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Discard
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (await confirm({ title: "Regenerate the content?", body: "The PDF is processed again from scratch and your edits to the sections are lost.", confirmLabel: "Regenerate" }))
                regenerate.mutate();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Regenerate
          </Button>
          <Button size="sm" variant="secondary" onClick={() => save.mutate()} loading={save.isPending} disabled={busy || !dirty}>
            <Save className="h-3.5 w-3.5" /> Save draft
          </Button>
          <Button size="sm" onClick={onApprove} loading={approve.isPending} disabled={busy}>
            <CheckCircle2 className="h-3.5 w-3.5" /> Approve & publish
          </Button>
        </div>
      </div>

      {draft.warnings.length > 0 && (
        <div className="rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4" /> Check these before approving
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-6">
            {draft.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <section className="grid gap-4 rounded-lg border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_10rem_6rem]">
        <Field label="Title">{(id) => <Input id={id} value={meta.title} maxLength={200} onChange={(e) => setM({ title: e.target.value })} />}</Field>
        <Field label="Type">
          {(id) => (
            <Select id={id} value={meta.type} onChange={(e) => setM({ type: e.target.value as MaterialType })}>
              {Object.entries(MATERIAL_TYPE_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Week">
          {(id) => <Input id={id} type="number" min={0} max={52} value={meta.week} onChange={(e) => setM({ week: e.target.value })} />}
        </Field>
        <Field label="Description" hint="Optional note shown to students" className="sm:col-span-3">
          {(id) => <Textarea id={id} rows={2} maxLength={1000} value={meta.description} onChange={(e) => setM({ description: e.target.value })} />}
        </Field>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:col-span-3">
          <button onClick={() => openSource({ url: draft.file_url, title: draft.title, page: 1 })} className="inline-flex items-center gap-1 text-tide hover:underline">
            <FileText className="h-3.5 w-3.5" /> {draft.file_name}
          </button>
          <span>{formatFileSize(draft.file_size)}</span>
          {draft.page_count > 0 && <span>{draft.page_count} pages</span>}
          {draft.uploaded_by_name && <span>Uploaded by {draft.uploaded_by_name}</span>}
        </p>
      </section>

      <ContentEditor
        value={content}
        onChange={(c) => {
          setContent(c);
          setDirty(true);
        }}
        fileUrl={draft.file_url}
        fileTitle={draft.title}
      />
    </div>
  );
}

export default function DraftReviewPage() {
  useDocumentTitle("Review upload");
  const { courseId = "", draftId = "" } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: draft, isLoading, error } = useQuery({
    queryKey: ["draft", draftId],
    queryFn: () => getDraft(draftId),
    refetchInterval: (q) => (q.state.data?.status === "processing" ? 3000 : false),
  });

  const regenerate = useMutation({
    mutationFn: () => regenerateDraft(draftId),
    onSuccess: (d) => qc.setQueryData(["draft", draftId], d),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const discard = useMutation({
    mutationFn: () => discardDraft(draftId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["drafts", courseId] });
      navigate(`/lecturer/courses/${courseId}?tab=materials`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <PageSpinner />;
  if (!draft) {
    if (error instanceof ApiError && error.status === 404)
      return (
        <EmptyState title="This draft is gone" action={<Button onClick={() => navigate(`/lecturer/courses/${courseId}?tab=materials`)}>Back to materials</Button>}>
          It was approved or discarded, possibly by a co-lecturer.
        </EmptyState>
      );
    return <NotFoundPage embedded />;
  }

  return (
    <div>
      <PageHeader
        back={{ to: `/lecturer/courses/${courseId}?tab=materials`, label: "Materials" }}
        eyebrow="Review upload"
        title={draft.title}
        description="Check the structured content generated from your PDF. Nothing is visible to students until you approve it."
      />
      {draft.status === "processing" || draft.status === "approving" ? (
        <Processing draft={draft} />
      ) : draft.status === "failed" ? (
        <EmptyState
          title="We couldn't process this PDF"
          action={
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => discard.mutate()} loading={discard.isPending}>
                Discard
              </Button>
              <Button onClick={() => regenerate.mutate()} loading={regenerate.isPending}>
                Try again
              </Button>
            </div>
          }
        >
          {draft.error || "Something went wrong while reading the file."}
        </EmptyState>
      ) : draft.content ? (
        <Review key={`${draft.id}-${draft.status}`} draft={draft} />
      ) : (
        <PageSpinner />
      )}
    </div>
  );
}
