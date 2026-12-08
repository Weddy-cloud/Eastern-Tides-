import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { getMaterialContent, updateMaterialContent } from "../../api/content";
import ContentEditor from "../../components/teach/ContentEditor";
import Button, { ButtonLink } from "../../components/ui/Button";

import PageHeader from "../../components/ui/PageHeader";
import { PageSpinner } from "../../components/ui/Spinner";

import { formatDate } from "../../lib/utils";
import type { MaterialContent } from "../../types/content";
import NotFoundPage from "../NotFoundPage";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";
import { contentProblems, fromEditable, toEditable, type EditableContent } from "../../lib/content";

function Editor({ material, courseId }: { material: MaterialContent; courseId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [content, setContent] = useState<EditableContent>(() =>
    toEditable({ summary: material.summary, learning_objectives: material.learning_objectives, sections: material.sections }),
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const save = useMutation({
    mutationFn: () => updateMaterialContent(material.material_id, fromEditable(content)),
    onSuccess: (data) => {
      setDirty(false);
      qc.setQueryData(["material-content", material.material_id], data);
      qc.invalidateQueries({ queryKey: ["materials", courseId] });
      qc.invalidateQueries({ queryKey: ["course-outline", courseId] });
      toast.success("Content published. The assistant is being re-indexed from it.");
      navigate(`/lecturer/courses/${courseId}?tab=materials`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onSave = async () => {
    const problems = contentProblems(content);
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    if (
      await confirm({
        title: "Publish these changes?",
        body: "Students see the new content straight away, and the assistant is re-indexed from it (it takes a minute).",
        confirmLabel: "Publish changes",
      })
    )
      save.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="sticky top-14 z-30 -mx-4 flex items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border lg:top-0">
        <p className="text-sm text-muted">
          {material.approved_at
            ? `Last approved ${formatDate(material.approved_at)}${material.approved_by_name ? ` by ${material.approved_by_name}` : ""}`
            : "Published content"}
          {dirty && " · unsaved changes"}
        </p>
        <div className="flex gap-2">
          <ButtonLink size="sm" variant="ghost" to={`/lecturer/courses/${courseId}?tab=materials`}>
            Cancel
          </ButtonLink>
          <Button size="sm" onClick={onSave} loading={save.isPending} disabled={!dirty}>
            <Save className="h-3.5 w-3.5" /> Publish changes
          </Button>
        </div>
      </div>
      <ContentEditor
        value={content}
        onChange={(c) => {
          setContent(c);
          setDirty(true);
        }}
        fileUrl={material.file_url}
        fileTitle={material.title}
      />
    </div>
  );
}

export default function EditContentPage() {
  const { courseId = "", materialId = "" } = useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["material-content", materialId],
    queryFn: () => getMaterialContent(materialId),
    refetchOnWindowFocus: false,
  });
  useDocumentTitle(data ? `Edit: ${data.title}` : null);
  if (isLoading) return <PageSpinner />;
  if (!data) return <NotFoundPage embedded />;
  return (
    <div>
      <PageHeader
        back={{ to: `/lecturer/courses/${courseId}?tab=materials`, label: "Materials" }}
        eyebrow="Edit content"
        title={data.title}
        description="Changes are published when you save, and the study assistant is re-indexed from the updated sections."
      />
      <Editor material={data} courseId={courseId} />
    </div>
  );
}
