import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { addLecturer, deleteCourse, getLecturers, getStudents, removeLecturer, updateCourse } from "../../api/courses";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { timeAgo } from "../../lib/utils";
import type { Course } from "../../types/course";
import Badge from "../ui/Badge";
import Button, { IconButton } from "../ui/Button";

import { Input } from "../ui/Field";

import CourseForm from "./CourseForm";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-8 first:border-0 first:pt-0 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        <h3 className="font-sans text-sm font-semibold">{title}</h3>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

function csvEscape(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export default function CourseSettings({ course }: { course: Course }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { data: me } = useCurrentUser();
  const [email, setEmail] = useState("");

  const lecturersQ = useQuery({ queryKey: ["lecturers", course.id], queryFn: () => getLecturers(course.id) });
  const studentsQ = useQuery({ queryKey: ["students", course.id], queryFn: () => getStudents(course.id) });

  const save = useMutation({
    mutationFn: (payload: Parameters<typeof updateCourse>[1]) => updateCourse(course.id, payload),
    onSuccess: (c) => {
      qc.setQueryData(["course", course.id], c);
      qc.invalidateQueries({ queryKey: ["courses"] });
      toast.success("Course updated.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const add = useMutation({
    mutationFn: () => addLecturer(course.id, email.trim()),
    onSuccess: () => {
      setEmail("");
      qc.invalidateQueries({ queryKey: ["lecturers", course.id] });
      toast.success("Lecturer added.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (userId: string) => removeLecturer(course.id, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lecturers", course.id] }),
  });

  const destroy = useMutation({
    mutationFn: () => deleteCourse(course.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      toast.success(`${course.code} deleted.`);
      navigate("/lecturer/courses");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const exportRoster = () => {
    const rows = [["Name", "Email", "Student ID", "Last active"], ...(studentsQ.data ?? []).map((s) => [s.name, s.email, s.student_id ?? "", s.last_seen_at ?? ""])];
    const blob = new Blob([rows.map((r) => r.map(csvEscape).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${course.code.replace(/\s+/g, "")}-roster.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const isOwner = me?.role === "admin" || me?.id === course.lecturer_id;

  return (
    <div className="max-w-5xl">
      <Section title="Details" description="How the course appears in the catalogue.">
        <div className="rounded-lg border border-line bg-surface p-5">
          <CourseForm
            initial={{
              code: course.code,
              title: course.title,
              description: course.description,
              department: course.department,
              level: course.level,
              semester: course.semester,
            }}
            submitLabel="Save details"
            loading={save.isPending}
            onSubmit={(v) => save.mutate(v)}
          />
        </div>
      </Section>

      <Section title="Lecturers" description="Co-lecturers and TAs can upload materials, answer questions and see insights.">
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {lecturersQ.data?.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.name || l.email}</span>
                <span className="block truncate text-xs text-muted">{l.email}</span>
              </span>
              {l.is_owner ? (
                <Badge tone="tide">Owner</Badge>
              ) : (
                <IconButton label="Remove lecturer" onClick={() => remove.mutate(l.id)}>
                  <X className="h-4 w-4" />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) add.mutate();
          }}
        >
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@university.edu" aria-label="Lecturer email" />
          <Button type="submit" variant="secondary" loading={add.isPending}>
            Add
          </Button>
        </form>
      </Section>

      <Section title={`Students (${studentsQ.data?.length ?? 0})`} description="Everyone enrolled in this course.">
        {studentsQ.data?.length ? (
          <>
            <div className="max-h-80 overflow-y-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2 font-medium">Name</th>
                    <th className="hidden px-4 py-2 font-medium sm:table-cell">Student ID</th>
                    <th className="px-4 py-2 text-right font-medium">Last active</th>
                  </tr>
                </thead>
                <tbody>
                  {studentsQ.data.map((s) => (
                    <tr key={s.id} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-2">
                        <span className="block">{s.name || "—"}</span>
                        <span className="block text-xs text-muted">{s.email}</span>
                      </td>
                      <td className="hidden px-4 py-2 font-mono text-xs sm:table-cell">{s.student_id ?? "—"}</td>
                      <td className="px-4 py-2 text-right text-xs text-muted">{s.last_seen_at ? timeAgo(s.last_seen_at) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button variant="secondary" size="sm" className="mt-3" onClick={exportRoster}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted">No students enrolled yet.</p>
        )}
      </Section>

      <Section title="Archive" description="Archived courses are hidden from the catalogue and closed to new enrollments.">
        <Button variant="secondary" onClick={() => save.mutate({ is_archived: !course.is_archived })} loading={save.isPending}>
          {course.is_archived ? "Restore course" : "Archive course"}
        </Button>
      </Section>

      {isOwner && (
        <Section title="Delete course" description="Permanently removes the course, its files, conversations, quizzes and FAQs.">
          <Button
            variant="danger"
            loading={destroy.isPending}
            onClick={async () => {
              if (
                await confirm({
                  title: `Delete ${course.code} permanently?`,
                  body: `All ${course.material_count} materials and every student conversation in this course will be erased. This cannot be undone.`,
                  confirmLabel: "Delete forever",
                  danger: true,
                })
              )
                destroy.mutate();
            }}
          >
            Delete course
          </Button>
        </Section>
      )}
    </div>
  );
}
