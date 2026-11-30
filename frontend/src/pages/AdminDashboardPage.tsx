import { useQuery } from "@tanstack/react-query";
import { Plus, Settings } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { createCourse, getCourses } from "../api/courses";
import { useCurrentUser } from "../hooks/useCurrentUser";
import type { CreateCoursePayload } from "../types/course";

export default function AdminDashboardPage() {
  const { data: user } = useCurrentUser();
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<CreateCoursePayload>({
    code: "",
    title: "",
    description: "",
    department: "",
    level: 100,
    semester: "First",
  });
  const [creating, setCreating] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-courses"],
    queryFn: () => getCourses({ limit: 100 }),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await createCourse(formData);
      setShowForm(false);
      setFormData({ code: "", title: "", description: "", department: "", level: 100, semester: "First" });
      refetch();
    } catch (err) {
      console.error("Failed to create course:", err);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="mt-1 text-gray-600">Manage your courses and materials</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark"
        >
          <Plus className="h-4 w-4" />
          New Course
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="mt-6 rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="text-lg font-semibold text-gray-900">Create New Course</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <input
              required
              placeholder="Course Code (e.g., CSC301)"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <input
              required
              placeholder="Course Title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <input
              required
              placeholder="Department"
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <select
              value={formData.level}
              onChange={(e) => setFormData({ ...formData, level: Number(e.target.value) })}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {[100, 200, 300, 400, 500].map((l) => (
                <option key={l} value={l}>Level {l}</option>
              ))}
            </select>
            <select
              value={formData.semester}
              onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="First">First Semester</option>
              <option value="Second">Second Semester</option>
            </select>
            <textarea
              required
              placeholder="Description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="col-span-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              rows={3}
            />
          </div>
          <div className="mt-4 flex gap-3">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Course"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {data?.items.map((course) => (
            <div
              key={course.id}
              className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    {course.code}
                  </span>
                  <h3 className="font-medium text-gray-900">{course.title}</h3>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  {course.material_count} materials &middot; {course.student_count} students
                </p>
              </div>
              <Link
                to={`/admin/courses/${course.id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Settings className="h-4 w-4" />
                Manage
              </Link>
            </div>
          ))}
          {!data?.items.length && (
            <div className="rounded-lg border-2 border-dashed border-gray-200 p-8 text-center text-gray-500">
              No courses yet. Create your first course above.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
