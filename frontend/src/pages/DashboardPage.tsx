import { BookOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../hooks/useCurrentUser";

export default function DashboardPage() {
  const { data: user, isLoading } = useCurrentUser();

  if (isLoading) {
    return <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">
        Welcome back{user?.first_name ? `, ${user.first_name}` : ""}
      </h1>
      <p className="mt-1 text-gray-600">
        {user?.role === "lecturer"
          ? "Manage your courses and materials"
          : "Browse your enrolled courses and study"}
      </p>

      <div className="mt-8">
        <h2 className="text-lg font-semibold text-gray-900">Quick Actions</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            to="/courses"
            className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md"
          >
            <BookOpen className="h-8 w-8 text-primary" />
            <div>
              <p className="font-medium text-gray-900">Browse Courses</p>
              <p className="text-sm text-gray-500">Find and enroll in courses</p>
            </div>
          </Link>

          {(user?.role === "lecturer" || user?.role === "admin") && (
            <Link
              to="/admin"
              className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md"
            >
              <BookOpen className="h-8 w-8 text-primary" />
              <div>
                <p className="font-medium text-gray-900">Admin Dashboard</p>
                <p className="text-sm text-gray-500">Manage courses and materials</p>
              </div>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
