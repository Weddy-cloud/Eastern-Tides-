export type UserRole = "student" | "lecturer" | "admin";

export interface User {
  id: string;
  clerk_id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  avatar_url: string | null;
  enrolled_courses: string[];
  created_at: string;
  updated_at: string;
}
