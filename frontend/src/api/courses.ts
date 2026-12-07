import type {
  Course,
  CourseFilters,
  CourseLecturer,
  CreateCoursePayload,
  Student,
  UpdateCoursePayload,
} from "../types/course";
import type { Paginated } from "../types/user";
import apiClient from "./client";

export async function getCourses(filters?: CourseFilters): Promise<Paginated<Course>> {
  const params = Object.fromEntries(
    Object.entries(filters ?? {}).filter(([, v]) => v !== undefined && v !== "" && v !== false),
  );
  const { data } = await apiClient.get("/courses", { params });
  return data;
}

export async function getDepartments(): Promise<string[]> {
  const { data } = await apiClient.get("/courses/departments");
  return data;
}

export async function getCourse(courseId: string): Promise<Course> {
  const { data } = await apiClient.get(`/courses/${courseId}`);
  return data;
}

export async function createCourse(payload: CreateCoursePayload): Promise<Course> {
  const { data } = await apiClient.post("/courses", payload);
  return data;
}

export async function updateCourse(courseId: string, payload: UpdateCoursePayload): Promise<Course> {
  const { data } = await apiClient.patch(`/courses/${courseId}`, payload);
  return data;
}

export async function deleteCourse(courseId: string): Promise<void> {
  await apiClient.delete(`/courses/${courseId}`);
}

export async function enrollCourse(courseId: string): Promise<void> {
  await apiClient.post(`/courses/${courseId}/enroll`);
}

export async function unenrollCourse(courseId: string): Promise<void> {
  await apiClient.delete(`/courses/${courseId}/enroll`);
}

export async function getStudents(courseId: string): Promise<Student[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/students`);
  return data;
}

export async function getLecturers(courseId: string): Promise<CourseLecturer[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/lecturers`);
  return data;
}

export async function addLecturer(courseId: string, email: string): Promise<void> {
  await apiClient.post(`/courses/${courseId}/lecturers`, { email });
}

export async function removeLecturer(courseId: string, userId: string): Promise<void> {
  await apiClient.delete(`/courses/${courseId}/lecturers/${userId}`);
}
