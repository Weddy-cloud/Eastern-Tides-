import type { CreateCoursePayload } from "./course";
import type { MaterialStatus, MaterialType } from "./material";
import type { User } from "./user";

export interface PlatformStats {
  users: number;
  students: number;
  lecturers: number;
  admins: number;
  suspended_users: number;
  active_users_last_7d: number;
  new_users_last_7d: number;
  courses: number;
  archived_courses: number;
  materials: number;
  failed_materials: number;
  processing_materials: number;
  drafts_in_review: number;
  questions: number;
  questions_last_7d: number;
  unanswered_last_7d: number;
  needs_review: number;
  discussions: number;
  unanswered_discussions: number;
  faqs: number;
  announcements: number;
}

export interface AuditLog {
  id: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface UserCourseLink {
  id: string;
  code: string;
  title: string;
  is_archived: boolean;
  is_owner: boolean;
}

export interface UserDetail {
  user: User;
  reputation: number;
  enrolled: UserCourseLink[];
  teaching: UserCourseLink[];
  counts: { messages: number; quizzes: number; questions: number; answers: number };
}

export interface AdminCourse {
  id: string;
  code: string;
  title: string;
  description: string;
  department: string;
  level: number;
  semester: CreateCoursePayload["semester"];
  is_archived: boolean;
  student_count: number;
  material_count: number;
  owner_name: string;
  owner_email: string;
  co_lecturer_count: number;
  created_at: string;
}

export interface AdminMaterial {
  id: string;
  course_id: string;
  course_code: string;
  title: string;
  type: MaterialType;
  file_name: string;
  file_url: string;
  status: MaterialStatus;
  index_error: string | null;
  page_count: number;
  chunk_count: number;
  uploaded_by_name: string;
  created_at: string;
}

export interface AdminDraft {
  id: string;
  course_id: string;
  course_code: string;
  title: string;
  status: "processing" | "review" | "approving" | "failed";
  error?: string | null;
  progress?: { done: number; total: number };
  uploaded_by_name: string;
  created_at: string;
}

export type ConversationFilter = "all" | "needs_review" | "downvoted" | "unanswered" | "verified";

export interface AdminConversation {
  id: string;
  question: string;
  answer: string;
  course_id: string | null;
  course_code: string;
  user_name: string;
  user_email: string;
  no_results: boolean;
  verified?: boolean;
  feedback: number | null;
  feedback_comment?: string | null;
  needs_review?: boolean;
  lecturer_reply?: string | null;
  created_at: string;
}

export interface AdminFaq {
  id: string;
  course_id: string;
  course_code: string;
  question: string;
  answer: string;
  hit_count?: number;
  created_at: string;
}

export interface AdminAnnouncement {
  id: string;
  course_id: string;
  course_code: string;
  title: string;
  body: string;
  pinned: boolean;
  author_name?: string;
  created_at: string;
}

export type BroadcastAudience = "everyone" | "students" | "lecturers" | "staff" | "course";

export interface BroadcastPayload {
  title: string;
  body?: string;
  link?: string;
  audience: BroadcastAudience;
  course_id?: string;
}
