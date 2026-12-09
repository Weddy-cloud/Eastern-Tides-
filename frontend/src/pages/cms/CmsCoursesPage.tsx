import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ExternalLink, Pencil, Plus, Trash2, UserRoundCog } from "lucide-react";
import { useState } from "react";
import { createCourseFor, getAdminCourses, transferCourse } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { deleteCourse, updateCourse } from "../../api/courses";
import { DataTable, FilterPills, SearchBox, Toolbar } from "../../components/cms/CmsKit";
import CourseForm from "../../components/teach/CourseForm";
import Badge, { CourseCode } from "../../components/ui/Badge";
import Button, { ButtonLink, IconButton } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Input } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useConfirm } from "../../hooks/useConfirm";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePageParam, useQueryParam } from "../../hooks/useQueryParam";
import { useToast } from "../../hooks/useToast";
import type { AdminCourse } from "../../types/admin";
import type { CreateCoursePayload } from "../../types/course";

const LIMIT = 25;
const STATES = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "archived", label: "Archived" },
] as const;
type State = (typeof STATES)[number]["id"];

function NewCourseDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [owner, setOwner] = useState("");
  const toast = useToast();
  const create = useMutation({
    mutationFn: (v: CreateCoursePayload) => createCourseFor({ ...v, owner_email: owner.trim() }),
    onSuccess: () => {
      toast.success("Course created.");
      setOwner("");
      onCreated();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onClose={onClose} title="New course" description="Create a course and assign it to a lecturer." size="lg">
      <Field label="Owner's email" hint="Must be a lecturer or admin who has signed in at least once." className="mb-4">
        {(id) => <Input id={id} type="email" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="lecturer@university.edu" />}
      </Field>
      <CourseForm submitLabel="Create course" loading={create.isPending} onCancel={onClose} onSubmit={(v) => owner.trim() && create.mutate(v)} />
    </Dialog>
  );
}

function EditCourseDialog({ course, onClose, onSaved }: { course: AdminCourse; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const save = useMutation({
    mutationFn: (v: CreateCoursePayload) => updateCourse(course.id, v),
    onSuccess: () => {
      toast.success("Course saved.");
      onSaved();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const initial: CreateCoursePayload = {
    code: course.code,
    title: course.title,
    description: course.description,
    department: course.department,
    level: course.level,
    semester: course.semester,
  };
  return (
    <Dialog open onClose={onClose} title={`Edit ${course.code}`} size="lg">
      <CourseForm initial={initial} submitLabel="Save" loading={save.isPending} onCancel={onClose} onSubmit={(v) => save.mutate(v)} />
    </Dialog>
  );
}

function TransferDialog({ course, onClose, onDone }: { course: AdminCourse; onClose: () => void; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [keep, setKeep] = useState(true);
  const toast = useToast();
  const transfer = useMutation({
    mutationFn: () => transferCourse(course.id, email.trim(), keep),
    onSuccess: () => {
      toast.success(`${course.code} now belongs to ${email.trim()}.`);
      onDone();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Transfer ${course.code}`}
      description={`Currently owned by ${course.owner_name || "nobody"}${course.owner_email ? ` (${course.owner_email})` : ""}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => transfer.mutate()} disabled={!email.includes("@")} loading={transfer.isPending}>
            Transfer
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="New owner's email">
          {(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} data-autofocus />}
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          Keep the current owner as a co-lecturer
        </label>
      </div>
    </Dialog>
  );
}

export default function CmsCoursesPage() {
  useDocumentTitle("Courses · Admin CMS");
  const [search, setSearch] = useQueryParam("q");
  const [state, setState] = useQueryParam("state", "all");
  const [page, setPage] = usePageParam();
  const debounced = useDebounced(search);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminCourse | null>(null);
  const [transferring, setTransferring] = useState<AdminCourse | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-courses", { search: debounced, state, page }],
    queryFn: () => getAdminCourses({ search: debounced, state: state as State, page, limit: LIMIT }),
    placeholderData: (p) => p,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-courses"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
    qc.invalidateQueries({ queryKey: ["courses"] });
  };

  const archive = useMutation({
    mutationFn: (c: AdminCourse) => updateCourse(c.id, { is_archived: !c.is_archived }),
    onSuccess: (c) => {
      refresh();
      toast.success(c.is_archived ? `${c.code} archived.` : `${c.code} restored.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (c: AdminCourse) => deleteCourse(c.id),
    onSuccess: () => {
      refresh();
      toast.success("Course deleted.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onDelete = async (c: AdminCourse) => {
    const ok = await confirm({
      title: `Delete ${c.code} permanently?`,
      body: `This deletes its ${c.material_count} materials, the AI index, chat history, FAQs, announcements and quizzes, and unenrolls ${c.student_count} students. Community questions are kept. Archive it instead if you might need it again.`,
      confirmLabel: "Delete course",
      danger: true,
    });
    if (ok) remove.mutate(c);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Admin CMS"
        title="Courses"
        description="Every course on the platform, including archived ones."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New course
          </Button>
        }
      />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search code, title or department" />
        <FilterPills options={STATES} value={state as State} onChange={setState} />
      </Toolbar>

      {isLoading ? (
        <SkeletonRows />
      ) : (
        <>
          <DataTable columns={["Course", "Owner", "Students", "Materials", ""]} empty={!data?.items.length} minWidth="48rem">
            {data?.items.map((c) => (
              <tr key={c.id}>
                <td>
                  <span className="flex items-center gap-2">
                    <CourseCode code={c.code} />
                    {c.is_archived && <Badge>Archived</Badge>}
                  </span>
                  <span className="block">{c.title}</span>
                  <span className="block text-xs text-muted">
                    {c.department} · Level {c.level} · {c.semester} semester
                  </span>
                </td>
                <td>
                  <span className="block">{c.owner_name || "—"}</span>
                  <span className="block text-xs text-muted">
                    {c.owner_email}
                    {c.co_lecturer_count > 0 && ` · +${c.co_lecturer_count} co-lecturer${c.co_lecturer_count > 1 ? "s" : ""}`}
                  </span>
                </td>
                <td className="font-mono text-xs">{c.student_count}</td>
                <td className="font-mono text-xs">{c.material_count}</td>
                <td>
                  <div className="flex justify-end gap-0.5">
                    <ButtonLink to={`/lecturer/courses/${c.id}`} variant="ghost" size="sm" title="Materials, students, lecturers, insights">
                      <ExternalLink className="h-3.5 w-3.5" /> Manage
                    </ButtonLink>
                    <IconButton label="Edit details" onClick={() => setEditing(c)}>
                      <Pencil className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Transfer ownership" onClick={() => setTransferring(c)}>
                      <UserRoundCog className="h-4 w-4" />
                    </IconButton>
                    <IconButton label={c.is_archived ? "Restore" : "Archive"} onClick={() => archive.mutate(c)} disabled={archive.isPending}>
                      {c.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                    </IconButton>
                    <IconButton label="Delete" onClick={() => onDelete(c)} className="hover:text-bad">
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
          <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
        </>
      )}

      <NewCourseDialog open={creating} onClose={() => setCreating(false)} onCreated={refresh} />
      {editing && <EditCourseDialog key={editing.id} course={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {transferring && <TransferDialog key={transferring.id} course={transferring} onClose={() => setTransferring(null)} onDone={refresh} />}
    </div>
  );
}
