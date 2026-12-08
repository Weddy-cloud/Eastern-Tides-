import { useQuery } from "@tanstack/react-query";
import { BarChart3, ExternalLink, FolderOpen, HelpCircle, Inbox, Megaphone, Settings, Users } from "lucide-react";
import { useParams } from "react-router-dom";
import { getReviewInbox } from "../../api/community";
import { getDrafts } from "../../api/content";
import { getCourse } from "../../api/courses";
import { getDiscussionStats } from "../../api/discussions";
import QuestionList from "../../components/community/QuestionList";
import AnnouncementsManager from "../../components/teach/AnnouncementsManager";
import CourseSettings from "../../components/teach/CourseSettings";
import FaqManager from "../../components/teach/FaqManager";
import InsightsPanel from "../../components/teach/InsightsPanel";
import MaterialsManager from "../../components/teach/MaterialsManager";
import ReviewInbox from "../../components/teach/ReviewInbox";
import { CourseCode } from "../../components/ui/Badge";
import { ButtonLink } from "../../components/ui/Button";
import PageHeader from "../../components/ui/PageHeader";
import { PageSpinner } from "../../components/ui/Spinner";
import Tabs, { type TabDef } from "../../components/ui/Tabs";
import { pluralize } from "../../lib/utils";
import NotFoundPage from "../NotFoundPage";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useTabParam } from "../../hooks/useTabParam";

type Tab = "materials" | "inbox" | "discussions" | "faq" | "announcements" | "insights" | "settings";

export default function ManageCoursePage() {
  const { courseId = "" } = useParams();
  const courseQ = useQuery({ queryKey: ["course", courseId], queryFn: () => getCourse(courseId) });
  useDocumentTitle(courseQ.data ? `Manage ${courseQ.data.code}` : null);
  const inboxQ = useQuery({
    queryKey: ["review", courseId],
    queryFn: () => getReviewInbox(courseId),
    enabled: !!courseQ.data?.can_manage,
  });
  const draftsQ = useQuery({
    queryKey: ["drafts", courseId],
    queryFn: () => getDrafts(courseId),
    enabled: !!courseQ.data?.can_manage,
  });
  const discussionQ = useQuery({ queryKey: ["discussion-stats", courseId], queryFn: () => getDiscussionStats(courseId) });

  const tabs: TabDef<Tab>[] = [
    {
      id: "materials",
      label: "Materials",
      count: draftsQ.data?.filter((d) => d.status === "review").length,
      icon: <FolderOpen className="h-3.5 w-3.5" />,
    },
    { id: "inbox", label: "Review inbox", count: inboxQ.data?.length, icon: <Inbox className="h-3.5 w-3.5" /> },
    { id: "discussions", label: "Discussions", count: discussionQ.data?.unanswered, icon: <Users className="h-3.5 w-3.5" /> },
    { id: "faq", label: "FAQ", icon: <HelpCircle className="h-3.5 w-3.5" /> },
    { id: "announcements", label: "Announcements", icon: <Megaphone className="h-3.5 w-3.5" /> },
    { id: "insights", label: "Insights", icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: "settings", label: "Settings", icon: <Settings className="h-3.5 w-3.5" /> },
  ];
  const [tab, setTab] = useTabParam(tabs, "materials");

  if (courseQ.isLoading) return <PageSpinner />;
  const course = courseQ.data;
  if (!course || !course.can_manage) return <NotFoundPage embedded />;

  return (
    <div>
      <PageHeader
        back={{ to: "/lecturer/courses", label: "My courses" }}
        eyebrow={
          <span className="flex items-center gap-3">
            <CourseCode code={course.code} />
            <span>
              {pluralize(course.student_count, "student")} · {pluralize(course.material_count, "material")}
            </span>
          </span>
        }
        title={course.title}
        actions={
          <ButtonLink to={`/courses/${course.id}`} variant="secondary" size="sm">
            <ExternalLink className="h-3.5 w-3.5" /> Student view
          </ButtonLink>
        }
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-8" />
      {tab === "materials" && <MaterialsManager courseId={course.id} />}
      {tab === "inbox" && <ReviewInbox courseId={course.id} />}
      {tab === "discussions" && (
        <div>
          <p className="mb-4 text-sm text-muted">
            Student questions about {course.code}. Your answers are labelled as from a lecturer, and you can accept answers or
            close questions here.
          </p>
          <QuestionList courseId={course.id} defaultSort="unanswered" />
        </div>
      )}
      {tab === "faq" && <FaqManager courseId={course.id} />}
      {tab === "announcements" && <AnnouncementsManager courseId={course.id} />}
      {tab === "insights" && <InsightsPanel courseId={course.id} />}
      {tab === "settings" && <CourseSettings course={course} />}
    </div>
  );
}
