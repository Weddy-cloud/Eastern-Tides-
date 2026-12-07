import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, FileSearch, HelpCircle, ListChecks, Megaphone, MessagesSquare, Settings2 } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { getAnnouncements } from "../api/community";
import { enrollCourse, getCourse, unenrollCourse } from "../api/courses";
import { errorMessage } from "../api/client";
import { getMaterials } from "../api/materials";
import ChatPanel from "../components/chat/ChatPanel";
import AnnouncementList from "../components/course/AnnouncementList";
import AssignmentHelper from "../components/course/AssignmentHelper";
import FaqList from "../components/course/FaqList";
import MaterialsList from "../components/course/MaterialsList";
import QuizBuilderDialog from "../components/course/QuizBuilderDialog";
import StudyGuideDialog from "../components/course/StudyGuideDialog";
import { CourseCode } from "../components/ui/Badge";
import Button, { ButtonLink } from "../components/ui/Button";
import { useConfirm } from "../components/ui/Dialog";
import EmptyState from "../components/ui/EmptyState";
import PageHeader from "../components/ui/PageHeader";
import { PageSpinner } from "../components/ui/Spinner";
import Tabs, { useTabParam, type TabDef } from "../components/ui/Tabs";
import { useToast } from "../components/ui/Toast";
import { isStaff, useCurrentUser } from "../hooks/useCurrentUser";
import { pluralize } from "../lib/utils";
import type { Material } from "../types/material";
import NotFoundPage from "./NotFoundPage";

type Tab = "materials" | "ask" | "assignment" | "faq" | "announcements";

export default function CourseDetailPage() {
  const { courseId = "" } = useParams();
  const { data: user } = useCurrentUser();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [guideFor, setGuideFor] = useState<Material | null>(null);
  const [quizFor, setQuizFor] = useState<string | undefined>();
  const [quizOpen, setQuizOpen] = useState(false);

  const courseQ = useQuery({ queryKey: ["course", courseId], queryFn: () => getCourse(courseId) });
  const materialsQ = useQuery({
    queryKey: ["materials", courseId],
    queryFn: () => getMaterials(courseId),
    refetchInterval: (q) => (q.state.data?.some((m) => m.status === "queued" || m.status === "processing") ? 5000 : false),
  });
  const announcementsQ = useQuery({ queryKey: ["announcements", courseId], queryFn: () => getAnnouncements(courseId) });

  const course = courseQ.data;
  const materials = materialsQ.data ?? [];
  const canStudy = !!course && (course.is_enrolled || isStaff(user));
  const hasReady = materials.some((m) => m.status === "ready");

  const tabs: TabDef<Tab>[] = [
    { id: "materials", label: "Materials", count: materials.length, icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: "ask", label: "Ask", icon: <MessagesSquare className="h-3.5 w-3.5" /> },
    { id: "assignment", label: "Assignment help", icon: <FileSearch className="h-3.5 w-3.5" /> },
    { id: "faq", label: "FAQ", icon: <HelpCircle className="h-3.5 w-3.5" /> },
    { id: "announcements", label: "Announcements", count: announcementsQ.data?.length, icon: <Megaphone className="h-3.5 w-3.5" /> },
  ];
  const [tab, setTab] = useTabParam(tabs, "materials");

  const enrollment = useMutation({
    mutationFn: (enroll: boolean) => (enroll ? enrollCourse(courseId) : unenrollCourse(courseId)),
    onSuccess: (_, enroll) => {
      qc.invalidateQueries({ queryKey: ["course", courseId] });
      qc.invalidateQueries({ queryKey: ["currentUser"] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      toast.success(enroll ? `You're enrolled in ${course?.code}.` : `You left ${course?.code}.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (courseQ.isLoading) return <PageSpinner />;
  if (!course) return <NotFoundPage embedded />;

  const leave = async () => {
    if (await confirm({ title: `Leave ${course.code}?`, body: "You can re-enroll at any time. Your conversations are kept.", confirmLabel: "Leave course" }))
      enrollment.mutate(false);
  };

  const gate = (content: React.ReactNode) =>
    !canStudy ? (
      <EmptyState
        title="Enroll to use the study assistant"
        action={<Button onClick={() => enrollment.mutate(true)} loading={enrollment.isPending}>Enroll in {course.code}</Button>}
      >
        Enrolled students can ask questions, get study guides, and take practice quizzes built from this course's materials.
      </EmptyState>
    ) : !hasReady ? (
      <EmptyState title="Nothing to search yet">
        The assistant becomes available once at least one material has finished processing.
      </EmptyState>
    ) : (
      content
    );

  return (
    <div>
      <PageHeader
        back={{ to: "/courses", label: "Catalogue" }}
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <CourseCode code={course.code} />
            <span>{course.department}</span>
            <span>Level {course.level}</span>
            <span>{course.semester} semester</span>
          </span>
        }
        title={course.title}
        description={
          <>
            {course.description && <p>{course.description}</p>}
            <p className="mt-2 text-[0.8125rem]">
              {course.lecturer_name && <>Taught by {course.lecturer_name} · </>}
              {pluralize(course.student_count, "student")} · {pluralize(course.material_count, "material")}
            </p>
          </>
        }
        actions={
          <>
            {course.can_manage && (
              <ButtonLink to={`/lecturer/courses/${course.id}`} variant="secondary" size="sm">
                <Settings2 className="h-3.5 w-3.5" /> Manage
              </ButtonLink>
            )}
            {canStudy && hasReady && (
              <Button variant="secondary" size="sm" onClick={() => { setQuizFor(undefined); setQuizOpen(true); }}>
                <ListChecks className="h-3.5 w-3.5" /> Practice quiz
              </Button>
            )}
            {course.is_enrolled ? (
              <Button variant="ghost" size="sm" onClick={leave}>
                Leave course
              </Button>
            ) : (
              !course.is_archived && (
                <Button size="sm" onClick={() => enrollment.mutate(true)} loading={enrollment.isPending}>
                  Enroll
                </Button>
              )
            )}
          </>
        }
      />

      {course.is_archived && (
        <p className="mb-6 rounded-md border border-warn/30 bg-warn-soft px-4 py-2.5 text-sm text-warn">
          This course is archived. Materials stay available, but new enrollments are closed.
        </p>
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-8" />

      {tab === "materials" &&
        (materialsQ.isLoading ? (
          <PageSpinner />
        ) : (
          <MaterialsList
            materials={materials}
            canStudy={canStudy}
            onStudyGuide={setGuideFor}
            onQuiz={(m) => {
              setQuizFor(m.id);
              setQuizOpen(true);
            }}
          />
        ))}
      {tab === "ask" && gate(<ChatPanel course={course} materials={materials} />)}
      {tab === "assignment" && gate(<AssignmentHelper courseId={course.id} />)}
      {tab === "faq" && <FaqList courseId={course.id} />}
      {tab === "announcements" && (
        <div className="max-w-3xl">
          <AnnouncementList items={announcementsQ.data ?? []} />
        </div>
      )}

      <StudyGuideDialog material={guideFor} onClose={() => setGuideFor(null)} />
      <QuizBuilderDialog open={quizOpen} materials={materials} initialMaterialId={quizFor} onClose={() => setQuizOpen(false)} />
    </div>
  );
}
