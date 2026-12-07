export type Semester = "First" | "Second" | "Summer";

export interface Course {
  id: string;
  code: string;
  title: string;
  description: string;
  department: string;
  level: number;
  semester: Semester;
  lecturer_id: string;
  lecturer_name?: string;
  student_count: number;
  material_count: number;
  is_archived: boolean;
  is_enrolled: boolean;
  can_manage: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateCoursePayload {
  code: string;
  title: string;
  description: string;
  department: string;
  level: number;
  semester: Semester;
}

export type UpdateCoursePayload = Partial<CreateCoursePayload> & { is_archived?: boolean };

export interface CourseFilters {
  search?: string;
  department?: string;
  level?: number;
  semester?: string;
  enrolled?: boolean;
  mine?: boolean;
  include_archived?: boolean;
  page?: number;
  limit?: number;
}

export interface Student {
  id: string;
  name: string;
  email: string;
  student_id: string | null;
  avatar_url: string | null;
  last_seen_at: string | null;
}

export interface CourseLecturer {
  id: string;
  name: string;
  email: string;
  is_owner: boolean;
}
