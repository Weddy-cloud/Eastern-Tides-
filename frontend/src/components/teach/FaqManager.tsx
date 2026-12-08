import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../api/client";
import { createFaq, deleteFaq, getFaqs, updateFaq } from "../../api/community";
import type { Faq } from "../../types/community";
import Button, { IconButton } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field, Input, Textarea } from "../ui/Field";
import EmptyState from "../ui/EmptyState";
import { SkeletonRows } from "../ui/Skeleton";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";

export default function FaqManager({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Faq | "new" | null>(null);
  const [form, setForm] = useState({ question: "", answer: "" });

  const { data, isLoading } = useQuery({ queryKey: ["faqs", courseId], queryFn: () => getFaqs(courseId) });

  const openEditor = (f: Faq | "new") => {
    setEditing(f);
    setForm(f === "new" ? { question: "", answer: "" } : { question: f.question, answer: f.answer });
  };

  const save = useMutation({
    mutationFn: () => (editing === "new" ? createFaq(courseId, form) : updateFaq((editing as Faq).id, form)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["faqs", courseId] });
      setEditing(null);
      toast.success("FAQ saved.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: deleteFaq,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["faqs", courseId] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-sm text-muted">Verified answers. The assistant prefers these over the materials when a question matches.</p>
        <Button size="sm" onClick={() => openEditor("new")}>
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>
      {isLoading ? (
        <SkeletonRows />
      ) : !data?.length ? (
        <EmptyState title="No FAQs yet">Add common questions here, or answer them from the review inbox.</EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {data.map((f) => (
            <li key={f.id} className="flex items-start gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{f.question}</p>
                <p className="mt-1 line-clamp-2 text-sm text-ink-2">{f.answer}</p>
                <p className="mt-1.5 font-mono text-[0.6875rem] text-muted">Used in {f.hit_count} answers</p>
              </div>
              <IconButton label="Edit" onClick={() => openEditor(f)}>
                <Pencil className="h-4 w-4" />
              </IconButton>
              <IconButton
                label="Delete"
                className="hover:text-bad"
                onClick={async () => {
                  if (await confirm({ title: "Delete this FAQ?", confirmLabel: "Delete", danger: true })) remove.mutate(f.id);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New FAQ" : "Edit FAQ"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={form.question.trim().length < 5 || !form.answer.trim()}>
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Question" hint="Phrase it the way students would ask.">
            {(id) => <Input id={id} value={form.question} maxLength={500} onChange={(e) => setForm({ ...form, question: e.target.value })} />}
          </Field>
          <Field label="Answer">
            {(id) => <Textarea id={id} rows={6} value={form.answer} maxLength={5000} onChange={(e) => setForm({ ...form, answer: e.target.value })} />}
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
