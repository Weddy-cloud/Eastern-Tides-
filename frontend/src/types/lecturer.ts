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
  drafts_to_review: number;
  drafts_processing: number;
  unanswered_discussions: number;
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
    drafts_to_review: number;
    unanswered_discussions: number;
  };
  courses: LecturerCourseSummary[];
  failed_materials: { id: string; title: string; course_id: string; course_code: string; error: string }[];
}
