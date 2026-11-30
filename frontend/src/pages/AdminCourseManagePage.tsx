import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BarChart3, Plus, Trash2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getCourse } from "../api/courses";
import { deleteMaterial, getMaterials } from "../api/materials";
import { cn, formatDate, formatFileSize } from "../lib/utils";

export default function AdminCourseManagePage() {
  const { courseId } = useParams<{ courseId: string }>();

  const { data: course } = useQuery({
    queryKey: ["course", courseId],
    queryFn: () => getCourse(courseId!),
    enabled: !!courseId,
  });

  const { data: materials, isLoading, refetch } = useQuery({
    queryKey: ["materials", courseId],
    queryFn: () => getMaterials(courseId!),
    enabled: !!courseId,
  });

  const handleDelete = async (materialId: string) => {
    if (!confirm("Are you sure you want to delete this material?")) return;
    try {
      await deleteMaterial(materialId);
      refetch();
    } catch (err) {
      console.error("Failed to delete material:", err);
    }
  };

  return (
    <div>
      <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
        <ArrowLeft className="h-4 w-4" />
        Back to admin
      </Link>

      <div className="mt-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {course?.code} — {course?.title}
          </h1>
          <p className="mt-1 text-gray-600">Manage materials for this course</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to={`/admin/courses/${courseId}/analytics`}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <BarChart3 className="h-4 w-4" />
            Analytics
          </Link>
          <Link
            to={`/admin/courses/${courseId}/upload`}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark"
          >
            <Plus className="h-4 w-4" />
            Upload Material
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : !materials?.length ? (
        <div className="mt-8 rounded-lg border-2 border-dashed border-gray-200 p-8 text-center text-gray-500">
          No materials yet. Upload your first material above.
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {materials.map((material) => (
            <div
              key={material.id}
              className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4"
            >
              <div>
                <p className="font-medium text-gray-900">{material.title}</p>
                <div className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                  <span className={cn(
                    "rounded-full px-2 py-0.5 font-medium",
                    material.type === "slides" && "bg-blue-100 text-blue-700",
                    material.type === "notes" && "bg-green-100 text-green-700",
                    material.type === "past_question" && "bg-amber-100 text-amber-700",
                    material.type === "other" && "bg-gray-100 text-gray-700",
                  )}>
                    {material.type.replace("_", " ")}
                  </span>
                  <span>{formatFileSize(material.file_size)}</span>
                  <span>{formatDate(material.created_at)}</span>
                  {material.is_indexed ? (
                    <span className="text-green-600">Indexed</span>
                  ) : material.index_error ? (
                    <span className="text-red-500" title={material.index_error}>Index failed</span>
                  ) : (
                    <span className="text-amber-500">Indexing...</span>
                  )}
                </div>
              </div>
              <button
                onClick={() => handleDelete(material.id)}
                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
