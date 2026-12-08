import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { deleteMaterial, getMaterials, reindexMaterial, updateMaterial } from "../../api/materials";
import { formatDate, formatFileSize } from "../../lib/utils";
import { MATERIAL_TYPE_LABELS, type Material, type MaterialType } from "../../types/material";
import MaterialStatus from "../course/MaterialStatus";

import Badge from "../ui/Badge";
import Button, { IconButton } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field, Input, Select, Textarea } from "../ui/Field";
import { SkeletonRows } from "../ui/Skeleton";

import DraftsPanel from "./DraftsPanel";
import MaterialUploader from "./MaterialUploader";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";
import { useOpenSource } from "../../hooks/useOpenSource";

function EditMaterialDialog({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({ title: "", type: "notes" as MaterialType, week: "", description: "" });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  if (material && loadedFor !== material.id) {
    setLoadedFor(material.id);
    setForm({
      title: material.title,
      type: material.type,
      week: material.week != null ? String(material.week) : "",
      description: material.description ?? "",
    });
  }

  const save = useMutation({
    mutationFn: () =>
      updateMaterial(material!.id, {
        title: form.title.trim(),
        type: form.type,
        week: form.week === "" ? null : Number(form.week),
        description: form.description.trim(),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["materials", material!.course_id] });
      toast.success("Material updated.");
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Dialog
      open={!!material}
      onClose={onClose}
      title="Edit material"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.title.trim()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Title">{(id) => <Input id={id} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            {(id) => (
              <Select id={id} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MaterialType })}>
                {Object.entries(MATERIAL_TYPE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Week" hint="Groups materials for students">
            {(id) => <Input id={id} type="number" min={0} max={52} value={form.week} onChange={(e) => setForm({ ...form, week: e.target.value })} />}
          </Field>
        </div>
        <Field label="Description" hint="Optional note shown to students">
          {(id) => <Textarea id={id} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
      </div>
    </Dialog>
  );
}

export default function MaterialsManager({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const open = useOpenSource();
  const [editing, setEditing] = useState<Material | null>(null);

  const { data: materials, isLoading } = useQuery({
    queryKey: ["materials", courseId],
    queryFn: () => getMaterials(courseId),
    refetchInterval: (q) => (q.state.data?.some((m) => m.status === "queued" || m.status === "processing") ? 4000 : false),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["materials", courseId] });
    qc.invalidateQueries({ queryKey: ["course", courseId] });
  };

  const reindex = useMutation({
    mutationFn: reindexMaterial,
    onSuccess: () => {
      refresh();
      toast.info("Re-indexing started.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: deleteMaterial,
    onSuccess: () => {
      refresh();
      toast.success("Material deleted.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onDelete = async (m: Material) => {
    if (
      await confirm({
        title: `Delete "${m.title}"?`,
        body: "The file is removed for students and the assistant will stop citing it. This can't be undone.",
        confirmLabel: "Delete",
        danger: true,
      })
    )
      remove.mutate(m.id);
  };

  const failed = materials?.filter((m) => m.status === "failed").length ?? 0;

  return (
    <div className="space-y-8">
      <MaterialUploader courseId={courseId} />

      <DraftsPanel courseId={courseId} />

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-sans text-sm font-semibold">Published ({materials?.length ?? 0})</h3>
          {failed > 0 && <span className="text-xs text-bad">{failed} need attention</span>}
        </div>
        {isLoading ? (
          <SkeletonRows />
        ) : !materials?.length ? (
          <p className="text-sm text-muted">Nothing uploaded yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {materials.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <button onClick={() => open({ url: m.file_url, title: m.title, page: 1 })} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium hover:text-tide">{m.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <Badge>{MATERIAL_TYPE_LABELS[m.type]}</Badge>
                    {m.week != null && <span>Week {m.week}</span>}
                    {m.page_count > 0 && <span>{m.page_count} pp</span>}
                    {m.section_count > 0 && <span>{m.section_count} sections</span>}
                    {m.chunk_count > 0 && <span>{m.chunk_count} passages</span>}
                    <span>{formatFileSize(m.file_size)}</span>
                    <span>{formatDate(m.created_at)}</span>
                    <MaterialStatus material={m} />
                  </span>
                  {m.status === "failed" && m.index_error && <span className="mt-1 block text-xs text-bad">{m.index_error}</span>}
                </button>
                <div className="flex shrink-0">
                  {m.section_count > 0 && (
                    <Link
                      to={`/lecturer/courses/${courseId}/materials/${m.id}/content`}
                      title="Edit content"
                      aria-label="Edit content"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-ink/5 hover:text-ink"
                    >
                      <BookOpenCheck className="h-4 w-4" />
                    </Link>
                  )}
                  {(m.status === "failed" || m.status === "ready") && (
                    <IconButton label="Re-index" onClick={() => reindex.mutate(m.id)}>
                      <RefreshCw className="h-4 w-4" />
                    </IconButton>
                  )}
                  <IconButton label="Edit" onClick={() => setEditing(m)}>
                    <Pencil className="h-4 w-4" />
                  </IconButton>
                  <IconButton label="Delete" onClick={() => onDelete(m)} className="hover:text-bad">
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <EditMaterialDialog material={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
