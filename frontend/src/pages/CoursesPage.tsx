import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { getCourses, getDepartments } from "../api/courses";
import CourseRow from "../components/course/CourseRow";
import EmptyState from "../components/ui/EmptyState";
import { Select } from "../components/ui/Field";
import PageHeader from "../components/ui/PageHeader";
import Pagination from "../components/ui/Pagination";
import { SkeletonRows } from "../components/ui/Skeleton";
import { useDebounced } from "../hooks/useDebounced";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const PAGE_SIZE = 20;

export default function CoursesPage() {
  useDocumentTitle("Course catalogue");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [level, setLevel] = useState<number | undefined>();
  const [semester, setSemester] = useState("");
  const [page, setPage] = useState(1);
  const debounced = useDebounced(search);

  const filters = { search: debounced, department, level, semester, page, limit: PAGE_SIZE };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["courses", filters],
    queryFn: () => getCourses(filters),
    placeholderData: (prev) => prev,
  });
  const { data: departments } = useQuery({ queryKey: ["departments"], queryFn: getDepartments, staleTime: 300_000 });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const reset = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="Find your courses"
        description="Enroll to unlock the study assistant, study guides and practice quizzes for a course."
      />

      <div className="mb-6 grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_8rem_9rem]">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => reset(setSearch)(e.target.value)}
            placeholder="Search by code, title or department"
            aria-label="Search courses"
            className="h-9 w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-sm focus:border-tide focus:outline-none focus:ring-2 focus:ring-tide/15"
          />
        </div>
        <Select value={department} onChange={(e) => reset(setDepartment)(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {departments?.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select
          value={level ?? ""}
          onChange={(e) => reset(setLevel)(e.target.value ? Number(e.target.value) : undefined)}
          aria-label="Level"
        >
          <option value="">All levels</option>
          {[100, 200, 300, 400, 500, 600].map((l) => (
            <option key={l} value={l}>
              Level {l}
            </option>
          ))}
        </Select>
        <Select value={semester} onChange={(e) => reset(setSemester)(e.target.value)} aria-label="Semester">
          <option value="">Any semester</option>
          <option value="First">First</option>
          <option value="Second">Second</option>
          <option value="Summer">Summer</option>
        </Select>
      </div>

      {isLoading ? (
        <SkeletonRows rows={6} />
      ) : !data?.items.length ? (
        <EmptyState title="No courses match">Try a broader search or clear the filters.</EmptyState>
      ) : (
        <>
          <p className="mb-2 font-mono text-[0.6875rem] text-muted">
            {data.total} {data.total === 1 ? "course" : "courses"}
            {isFetching && " · updating"}
          </p>
          <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {data.items.map((c) => (
              <CourseRow key={c.id} course={c} />
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
