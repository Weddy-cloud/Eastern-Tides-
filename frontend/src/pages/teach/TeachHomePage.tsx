import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { createCourse, getCourses } from "../../api/courses";
import CourseRow from "../../components/course/CourseRow";
import CourseForm from "../../components/teach/CourseForm";
import Button from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";

export default function TeachHomePage() {
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ["courses", { mine: true, include_archived: showArchived }],
    queryFn: () => getCourses({ mine: true, include_archived: showArchived, limit: 100 }),
  });

  const create = useMutation({
    mutationFn: createCourse,
    onSuccess: (course) => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      toast.success(`${course.code} created. Upload your first materials.`);
      navigate(`/teach/courses/${course.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Teaching"
        title="My courses"
        description="Upload materials, answer what the assistant couldn't, and see where students are stuck."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New course
          </Button>
        }
      />

      <label className="mb-3 flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="accent-tide" />
        Show archived
      </label>

      {isLoading ? (
        <SkeletonRows rows={3} />
      ) : !data?.items.length ? (
        <EmptyState title="Create your first course" action={<Button onClick={() => setCreating(true)}>New course</Button>}>
          Then upload slides, notes and past questions. Students get an assistant that answers only from what you upload.
        </EmptyState>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {data.items.map((c) => (
            <CourseRow key={c.id} course={c} to={`/teach/courses/${c.id}`} />
          ))}
        </div>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} title="New course" size="lg">
        <CourseForm submitLabel="Create course" loading={create.isPending} onSubmit={(v) => create.mutate(v)} onCancel={() => setCreating(false)} />
      </Dialog>
    </div>
  );
}
