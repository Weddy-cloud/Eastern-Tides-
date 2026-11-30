import type {
  Course,
  CourseFilters,
  CreateCoursePayload,
  UpdateCoursePayload,
} from "../types/course";
import apiClient from "./client";

interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export async function getCourses(
  filters?: CourseFilters,
): Promise<PaginatedResponse<Course>> {
  const { data } = await apiClient.get("/courses", { params: filters });
  return data;
}

export async function getCourse(courseId: string): Promise<Course> {
  const { data } = await apiClient.get(`/courses/${courseId}`);
  return data;
}

export async function createCourse(
  payload: CreateCoursePayload,
): Promise<Course> {
  const { data } = await apiClient.post("/courses", payload);
  return data;
}

export async function updateCourse(
  courseId: string,
  payload: UpdateCoursePayload,
): Promise<Course> {
  const { data } = await apiClient.put(`/courses/${courseId}`, payload);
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
