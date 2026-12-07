export interface LecturerCourseSummary {
  id: string;
  code: string;
  title: string;
  is_archived: boolean;
  is_owner: boolean;
  student_count: number;
  materials: { ready: number; processing: number; queued: number; failed: number };
  open_reviews: number;
  questions_7d: number;
  unanswered_7d: number;
}

export interface LecturerOverview {
  totals: {
    courses: number;
    students: number;
    materials: number;
    indexing: number;
    open_reviews: number;
    questions_7d: number;
    unanswered_7d: number;
  };
  courses: LecturerCourseSummary[];
  failed_materials: { id: string; title: string; course_id: string; course_code: string; error: string }[];
}
