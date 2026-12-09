import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import HomeRedirect from "./components/auth/HomeRedirect";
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
const LecturerOverviewPage = lazy(() => import("./pages/lecturer/LecturerOverviewPage"));
const LecturerCoursesPage = lazy(() => import("./pages/lecturer/LecturerCoursesPage"));
const ManageCoursePage = lazy(() => import("./pages/lecturer/ManageCoursePage"));
const CmsOverviewPage = lazy(() => import("./pages/cms/CmsOverviewPage"));
const CmsUsersPage = lazy(() => import("./pages/cms/CmsUsersPage"));
const CmsUserDetailPage = lazy(() => import("./pages/cms/CmsUserDetailPage"));
const CmsCoursesPage = lazy(() => import("./pages/cms/CmsCoursesPage"));
const CmsMaterialsPage = lazy(() => import("./pages/cms/CmsMaterialsPage"));
const CmsPublishingPage = lazy(() => import("./pages/cms/CmsPublishingPage"));
const CmsConversationsPage = lazy(() => import("./pages/cms/CmsConversationsPage"));
const CmsBroadcastPage = lazy(() => import("./pages/cms/CmsBroadcastPage"));
const CmsAuditPage = lazy(() => import("./pages/cms/CmsAuditPage"));
const LessonReaderPage = lazy(() => import("./pages/LessonReaderPage"));
const DraftReviewPage = lazy(() => import("./pages/lecturer/DraftReviewPage"));
const EditContentPage = lazy(() => import("./pages/lecturer/EditContentPage"));
const CommunityPage = lazy(() => import("./pages/community/CommunityPage"));
const QuestionPage = lazy(() => import("./pages/community/QuestionPage"));
const AskQuestionPage = lazy(() => import("./pages/community/AskQuestionPage"));

/** The community lives at /community, /lecturer/community in the lecturer portal, and /cms/community in the admin CMS. */
function communityRoutes(base: string) {
  return [
    <Route key={base} path={base} element={<CommunityPage />} />,
    <Route key={`${base}/ask`} path={`${base}/ask`} element={<AskQuestionPage />} />,
    <Route key={`${base}/q`} path={`${base}/questions/:questionId`} element={<QuestionPage />} />,
  ];
}

/** Redirects old URLs (from bookmarks and stored notifications), keeping the query string. */
function LegacyRedirect({ to, tab }: { to: (id: string) => string; tab?: string }) {
  const { courseId = "" } = useParams();
  const { search } = useLocation();
  const query = search || (tab ? `?tab=${tab}` : "");
  return <Navigate to={`${to(courseId)}${query}`} replace />;
}

const manageUrl = (id: string) => `/lecturer/courses/${id}`;

export default function App() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sign-in/*" element={<AuthPage mode="sign-in" />} />
        <Route path="/sign-up/*" element={<AuthPage mode="sign-up" />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/home" element={<HomeRedirect />} />

          {/* Student learning area */}
          <Route element={<AppShell variant="student" />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/courses" element={<CoursesPage />} />
            <Route path="/courses/:courseId" element={<CourseDetailPage />} />
            <Route path="/courses/:courseId/lessons/:materialId" element={<LessonReaderPage />} />
            {communityRoutes("/community")}
            <Route path="/courses/:courseId/ask" element={<LegacyRedirect to={(id) => `/courses/${id}`} tab="assignment" />} />
            <Route path="/quizzes/:quizId" element={<QuizPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          {/* Admin CMS: separate shell, admins only */}
          <Route element={<RoleGuard roles={["admin"]} />}>
            <Route element={<AppShell variant="admin" />}>
              <Route path="/cms" element={<CmsOverviewPage />} />
              <Route path="/cms/users" element={<CmsUsersPage />} />
              <Route path="/cms/users/:userId" element={<CmsUserDetailPage />} />
              <Route path="/cms/courses" element={<CmsCoursesPage />} />
              <Route path="/cms/materials" element={<CmsMaterialsPage />} />
              <Route path="/cms/publishing" element={<CmsPublishingPage />} />
              <Route path="/cms/conversations" element={<CmsConversationsPage />} />
              <Route path="/cms/broadcast" element={<CmsBroadcastPage />} />
              <Route path="/cms/audit" element={<CmsAuditPage />} />
              {communityRoutes("/cms/community")}
            </Route>
            <Route path="/admin" element={<Navigate to="/cms" replace />} />
          </Route>

          {/* Lecturer portal: separate shell, lecturers and admins only */}
          <Route element={<RoleGuard roles={["lecturer", "admin"]} />}>
            <Route element={<AppShell variant="lecturer" />}>
              <Route path="/lecturer" element={<LecturerOverviewPage />} />
              <Route path="/lecturer/courses" element={<LecturerCoursesPage />} />
              <Route path="/lecturer/courses/:courseId" element={<ManageCoursePage />} />
              <Route path="/lecturer/courses/:courseId/drafts/:draftId" element={<DraftReviewPage />} />
              <Route path="/lecturer/courses/:courseId/materials/:materialId/content" element={<EditContentPage />} />
              {communityRoutes("/lecturer/community")}
            </Route>

            <Route path="/teach" element={<Navigate to="/lecturer/courses" replace />} />
            <Route path="/teach/courses/:courseId" element={<LegacyRedirect to={manageUrl} />} />
            <Route path="/manage/courses/:courseId" element={<LegacyRedirect to={manageUrl} />} />
            <Route path="/admin/courses/:courseId" element={<LegacyRedirect to={manageUrl} />} />
            <Route path="/admin/courses/:courseId/upload" element={<LegacyRedirect to={manageUrl} tab="materials" />} />
            <Route path="/admin/courses/:courseId/analytics" element={<LegacyRedirect to={manageUrl} tab="insights" />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
