import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import RoleGuard from "./components/auth/RoleGuard";
import AppShell from "./components/layout/AppShell";
import { PageSpinner } from "./components/ui/Spinner";
import LandingPage from "./pages/LandingPage";
import NotFoundPage from "./pages/NotFoundPage";

const AuthPage = lazy(() => import("./pages/AuthPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const CoursesPage = lazy(() => import("./pages/CoursesPage"));
const CourseDetailPage = lazy(() => import("./pages/CourseDetailPage"));
const QuizPage = lazy(() => import("./pages/QuizPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const TeachHomePage = lazy(() => import("./pages/teach/TeachHomePage"));
const ManageCoursePage = lazy(() => import("./pages/teach/ManageCoursePage"));
const AdminPage = lazy(() => import("./pages/admin/AdminPage"));

function LegacyRedirect({ to, tab }: { to: (id: string) => string; tab?: string }) {
  const { courseId = "" } = useParams();
  return <Navigate to={`${to(courseId)}${tab ? `?tab=${tab}` : ""}`} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sign-in/*" element={<AuthPage mode="sign-in" />} />
        <Route path="/sign-up/*" element={<AuthPage mode="sign-up" />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/courses" element={<CoursesPage />} />
            <Route path="/courses/:courseId" element={<CourseDetailPage />} />
            <Route path="/courses/:courseId/ask" element={<LegacyRedirect to={(id) => `/courses/${id}`} tab="assignment" />} />
            <Route path="/quizzes/:quizId" element={<QuizPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            <Route element={<RoleGuard roles={["lecturer", "admin"]} />}>
              <Route path="/teach" element={<TeachHomePage />} />
              <Route path="/teach/courses/:courseId" element={<ManageCoursePage />} />
              <Route path="/manage/courses/:courseId" element={<LegacyRedirect to={(id) => `/teach/courses/${id}`} />} />
              <Route path="/admin/courses/:courseId" element={<LegacyRedirect to={(id) => `/teach/courses/${id}`} />} />
              <Route path="/admin/courses/:courseId/upload" element={<LegacyRedirect to={(id) => `/teach/courses/${id}`} />} />
              <Route
                path="/admin/courses/:courseId/analytics"
                element={<LegacyRedirect to={(id) => `/teach/courses/${id}`} tab="insights" />}
              />
            </Route>

            <Route element={<RoleGuard roles={["admin"]} />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
