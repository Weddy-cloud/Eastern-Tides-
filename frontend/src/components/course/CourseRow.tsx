import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { pluralize } from "../../lib/utils";
import type { Course } from "../../types/course";
import Badge, { CourseCode } from "../ui/Badge";

export default function CourseRow({ course, to }: { course: Course; to?: string }) {
  return (
    <Link
      to={to ?? `/courses/${course.id}`}
      className="group grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-baseline gap-4 px-4 py-3.5 transition-colors hover:bg-paper/70 sm:grid-cols-[6.5rem_minmax(0,1fr)_12rem_auto]"
    >
      <CourseCode code={course.code} />
      <span className="min-w-0">
        <span className="block truncate font-medium group-hover:text-tide">{course.title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {course.department} · Level {course.level}
          {course.lecturer_name ? ` · ${course.lecturer_name}` : ""}
        </span>
      </span>
      <span className="hidden text-xs text-muted sm:block">
        {pluralize(course.material_count, "material")} · {pluralize(course.student_count, "student")}
      </span>
      <span className="flex items-center gap-2">
        {course.is_enrolled && <Badge tone="tide">Enrolled</Badge>}
        {course.is_archived && <Badge>Archived</Badge>}
        <ArrowUpRight className="h-4 w-4 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
    </Link>
  );
}
