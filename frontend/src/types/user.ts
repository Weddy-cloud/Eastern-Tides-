export type UserRole = "student" | "lecturer" | "admin";

export interface User {
  id: string;
  clerk_id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  avatar_url: string | null;
  student_id?: string | null;
  department?: string | null;
  level?: number | null;
  enrolled_courses: string[];
  is_suspended?: boolean;
  created_at: string;
  updated_at: string;
  last_seen_at?: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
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

export interface PlatformStats {
  users: number;
  students: number;
  lecturers: number;
  courses: number;
  materials: number;
  failed_materials: number;
  questions: number;
  questions_last_7d: number;
  unanswered_last_7d: number;
  active_users_last_7d: number;
}
