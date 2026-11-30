export interface Course {
  id: string;
  code: string;
  title: string;
  description: string;
  department: string;
  level: number;
  semester: string;
  lecturer_id: string;
  lecturer_name?: string;
  student_count: number;
  material_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateCoursePayload {
  code: string;
  title: string;
  description: string;
  department: string;
  level: number;
  semester: string;
}

export interface UpdateCoursePayload extends Partial<CreateCoursePayload> {}

export interface CourseFilters {
  search?: string;
  department?: string;
  level?: number;
  semester?: string;
  page?: number;
  limit?: number;
}
