import { SignIn, SignUp } from "@clerk/clerk-react";
import { Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import RoleGuard from "./components/auth/RoleGuard";
import PageLayout from "./components/layout/PageLayout";
import AdminCourseManagePage from "./pages/AdminCourseManagePage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AnalyticsDashboardPage from "./pages/AnalyticsDashboardPage";
import AssignmentHelperPage from "./pages/AssignmentHelperPage";
import CourseDetailPage from "./pages/CourseDetailPage";
import CoursesPage from "./pages/CoursesPage";
import DashboardPage from "./pages/DashboardPage";
import LandingPage from "./pages/LandingPage";
import MaterialUploadPage from "./pages/MaterialUploadPage";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/sign-in/*"
        element={
          <div className="flex min-h-screen items-center justify-center bg-gray-50">
            <SignIn routing="path" path="/sign-in" />
          </div>
        }
      />
      <Route
        path="/sign-up/*"
        element={
          <div className="flex min-h-screen items-center justify-center bg-gray-50">
            <SignUp routing="path" path="/sign-up" />
          </div>
        }
      />

      <Route element={<ProtectedRoute />}>
        <Route element={<PageLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/courses/:courseId" element={<CourseDetailPage />} />
          <Route path="/courses/:courseId/ask" element={<AssignmentHelperPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<RoleGuard roles={["lecturer", "admin"]} />}>
          <Route element={<PageLayout />}>
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/courses/:courseId" element={<AdminCourseManagePage />} />
            <Route path="/admin/courses/:courseId/upload" element={<MaterialUploadPage />} />
            <Route path="/admin/courses/:courseId/analytics" element={<AnalyticsDashboardPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
