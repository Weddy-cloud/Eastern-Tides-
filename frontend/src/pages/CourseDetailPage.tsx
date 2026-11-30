import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getCourse } from "../api/courses";
import { getMaterials } from "../api/materials";
import ChatWidget from "../components/chat/ChatWidget";
import { cn, formatDate, formatFileSize } from "../lib/utils";

export default function CourseDetailPage() {
  const { courseId } = useParams<{ courseId: string }>();

  const { data: course, isLoading: courseLoading } = useQuery({
    queryKey: ["course", courseId],
    queryFn: () => getCourse(courseId!),
    enabled: !!courseId,
  });

  const { data: materials, isLoading: materialsLoading } = useQuery({
    queryKey: ["materials", courseId],
    queryFn: () => getMaterials(courseId!),
    enabled: !!courseId,
  });

  if (courseLoading) {
    return <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  if (!course) {
    return <div className="py-12 text-center text-gray-500">Course not found</div>;
  }

  return (
    <div>
      <Link to="/courses" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
        <ArrowLeft className="h-4 w-4" />
        Back to courses
      </Link>

      <div className="mt-4">
        <div className="flex items-start justify-between">
          <div>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              {course.code}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">{course.title}</h1>
            <p className="mt-1 text-gray-600">{course.description}</p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-4 text-sm text-gray-500">
          <span>{course.department}</span>
          <span>Level {course.level}</span>
          <span>{course.semester} Semester</span>
        </div>
      </div>

      <div className="mt-8">
        <h2 className="text-lg font-semibold text-gray-900">Materials</h2>

        {materialsLoading ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : !materials?.length ? (
          <div className="mt-4 rounded-lg border-2 border-dashed border-gray-200 p-8 text-center text-gray-500">
            No materials uploaded yet.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {materials.map((material) => (
              <div
                key={material.id}
                className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-8 w-8 text-gray-400" />
                  <div>
                    <p className="font-medium text-gray-900">{material.title}</p>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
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
                      {material.is_indexed && (
                        <span className="text-green-600">Indexed</span>
                      )}
                      {material.index_error && (
                        <span className="text-red-500">Index failed</span>
                      )}
                    </div>
                  </div>
                </div>
                <a
                  href={material.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                >
                  <Download className="h-5 w-5" />
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {materials && materials.some((m) => m.is_indexed) && (
        <ChatWidget courseId={courseId!} courseName={course.title} />
      )}
    </div>
  );
}
