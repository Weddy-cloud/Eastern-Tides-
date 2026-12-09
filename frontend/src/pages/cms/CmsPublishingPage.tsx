import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Pin, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getAdminAnnouncements, getAdminFaqs } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { deleteAnnouncement, deleteFaq, updateAnnouncement, updateFaq } from "../../api/community";
import { SearchBox, Toolbar } from "../../components/cms/CmsKit";
import { CourseCode } from "../../components/ui/Badge";
import Button, { IconButton } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Input, Textarea } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import Tabs, { type TabDef } from "../../components/ui/Tabs";
import { useConfirm } from "../../hooks/useConfirm";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePageParam, useQueryParam } from "../../hooks/useQueryParam";
import { useTabParam } from "../../hooks/useTabParam";
import { useToast } from "../../hooks/useToast";
import { timeAgo } from "../../lib/utils";
import type { AdminAnnouncement, AdminFaq } from "../../types/admin";

const LIMIT = 25;

/** Edits a pair of text fields (FAQ question/answer, announcement title/body). Keyed on the item. */
function EditDialog({
  title,
  labels,
  initial,
  onSave,
  onClose,
  saving,
}: {
  title: string;
  labels: [string, string];
  initial: [string, string];
  onSave: (a: string, b: string) => void;
  onClose: () => void;
  saving: boolean;
}) {
  const [a, setA] = useState(initial[0]);
  const [b, setB] = useState(initial[1]);
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(a.trim(), b.trim())} disabled={a.trim().length < 3 || !b.trim()} loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={labels[0]}>{(id) => <Input id={id} value={a} onChange={(e) => setA(e.target.value)} />}</Field>
        <Field label={labels[1]}>{(id) => <Textarea id={id} rows={8} value={b} onChange={(e) => setB(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

function useListState() {
  const [search, setSearch] = useQueryParam("q");
  const [page, setPage] = usePageParam();
  return { search, setSearch, page, setPage, debounced: useDebounced(search) };
}

function Faqs() {
  const { search, setSearch, page, setPage, debounced } = useListState();
  const [editing, setEditing] = useState<AdminFaq | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-faqs", { search: debounced, page }],
    queryFn: () => getAdminFaqs({ search: debounced, page, limit: LIMIT }),
    placeholderData: (p) => p,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-faqs"] });
  const save = useMutation({
    mutationFn: ({ id, question, answer }: { id: string; question: string; answer: string }) => updateFaq(id, { question, answer }),
    onSuccess: () => {
      refresh();
      setEditing(null);
      toast.success("FAQ saved. The assistant uses the new answer straight away.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({ mutationFn: deleteFaq, onSuccess: refresh, onError: (e) => toast.error(errorMessage(e)) });

  return (
    <>
      <p className="mb-4 text-sm text-muted">Lecturer-verified answers. When a student asks something close to one of these, the assistant answers from it first.</p>
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search questions and answers" />
      </Toolbar>
      {isLoading ? (
        <SkeletonRows />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {data?.items.map((f) => (
            <li key={f.id} className="flex gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <CourseCode code={f.course_code} />
                  {f.question}
                </p>
                <p className="mt-1 line-clamp-2 text-sm text-ink-2">{f.answer}</p>
                <p className="mt-1 text-xs text-muted">
                  Used {f.hit_count ?? 0} times · {timeAgo(f.created_at)}
                </p>
              </div>
              <IconButton label="Edit" onClick={() => setEditing(f)}>
                <Pencil className="h-4 w-4" />
              </IconButton>
              <IconButton
                label="Delete"
                className="hover:text-bad"
                onClick={async () => {
                  if (await confirm({ title: "Delete this FAQ?", body: f.question, confirmLabel: "Delete", danger: true })) remove.mutate(f.id);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
          {!data?.items.length && <li className="px-4 py-10 text-center text-sm text-muted">No FAQs yet.</li>}
        </ul>
      )}
      <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
      {editing && (
        <EditDialog
          key={editing.id}
          title={`Edit FAQ · ${editing.course_code}`}
          labels={["Question", "Answer"]}
          initial={[editing.question, editing.answer]}
          saving={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(question, answer) => save.mutate({ id: editing.id, question, answer })}
        />
      )}
    </>
  );
}

function Announcements() {
  const { search, setSearch, page, setPage, debounced } = useListState();
  const [editing, setEditing] = useState<AdminAnnouncement | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-announcements", { search: debounced, page }],
    queryFn: () => getAdminAnnouncements({ search: debounced, page, limit: LIMIT }),
    placeholderData: (p) => p,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-announcements"] });
  const onError = (e: unknown) => toast.error(errorMessage(e));
  const save = useMutation({
    mutationFn: ({ id, ...payload }: { id: string; title?: string; body?: string; pinned?: boolean }) => updateAnnouncement(id, payload),
    onSuccess: () => {
      refresh();
      setEditing(null);
    },
    onError,
  });
  const remove = useMutation({ mutationFn: deleteAnnouncement, onSuccess: refresh, onError });

  return (
    <>
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search announcements" />
      </Toolbar>
      {isLoading ? (
        <SkeletonRows />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {data?.items.map((a) => (
            <li key={a.id} className="flex gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <CourseCode code={a.course_code} />
                  {a.title}
                  {a.pinned && <Pin className="h-3.5 w-3.5 text-sun" aria-label="Pinned" />}
                </p>
                <p className="mt-1 line-clamp-2 text-sm text-ink-2">{a.body}</p>
                <p className="mt-1 text-xs text-muted">
                  {a.author_name && `${a.author_name} · `}
                  {timeAgo(a.created_at)}
                </p>
              </div>
              <IconButton label={a.pinned ? "Unpin" : "Pin"} onClick={() => save.mutate({ id: a.id, pinned: !a.pinned })}>
                <Pin className="h-4 w-4" />
              </IconButton>
              <IconButton label="Edit" onClick={() => setEditing(a)}>
                <Pencil className="h-4 w-4" />
              </IconButton>
              <IconButton
                label="Delete"
                className="hover:text-bad"
                onClick={async () => {
                  if (await confirm({ title: `Delete "${a.title}"?`, confirmLabel: "Delete", danger: true })) remove.mutate(a.id);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
          {!data?.items.length && <li className="px-4 py-10 text-center text-sm text-muted">No announcements yet.</li>}
        </ul>
      )}
      <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
      {editing && (
        <EditDialog
          key={editing.id}
          title={`Edit announcement · ${editing.course_code}`}
          labels={["Title", "Body"]}
          initial={[editing.title, editing.body]}
          saving={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(title, body) => save.mutate({ id: editing.id, title, body })}
        />
      )}
    </>
  );
}

type Tab = "faqs" | "announcements";
const TABS: TabDef<Tab>[] = [
  { id: "faqs", label: "Verified FAQs" },
  { id: "announcements", label: "Announcements" },
];

export default function CmsPublishingPage() {
  useDocumentTitle("FAQs & announcements · Admin CMS");
  const [tab] = useTabParam(TABS, "faqs");
  const [, setParams] = useSearchParams();
  // A fresh tab starts unfiltered, rather than inheriting the other tab's search and page.
  const setTab = (t: Tab) => setParams(t === "faqs" ? {} : { tab: t }, { replace: true });
  return (
    <div>
      <PageHeader eyebrow="Admin CMS" title="FAQs & announcements" description="What lecturers have published to students, across every course." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-6" />
      {tab === "faqs" ? <Faqs /> : <Announcements />}
    </div>
  );
}
