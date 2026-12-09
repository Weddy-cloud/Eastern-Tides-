import type {
  AdminAnnouncement,
  AdminConversation,
  AdminCourse,
  AdminDraft,
  AdminFaq,
  AdminMaterial,
  AuditLog,
  BroadcastPayload,
  ConversationFilter,
  PlatformStats,
  UserDetail,
} from "../types/admin";
import type { CreateCoursePayload } from "../types/course";
import type { MaterialStatus } from "../types/material";
import type { Paginated, User, UserRole } from "../types/user";
import apiClient from "./client";

/** Calls behind the /cms console. Every endpoint here is admin-only on the server. */

const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== null));

interface PageParams {
  search?: string;
  page?: number;
  limit?: number;
}

export async function getPlatformStats(): Promise<PlatformStats> {
  const { data } = await apiClient.get("/admin/stats");
  return data;
}

// ---- people

export async function getUsers(params: PageParams & { role?: string; suspended?: boolean }): Promise<Paginated<User>> {
  const { data } = await apiClient.get("/admin/users", { params: clean(params) });
  return data;
}

export async function getUserDetail(userId: string): Promise<UserDetail> {
  const { data } = await apiClient.get(`/admin/users/${userId}`);
  return data;
}

export async function updateUser(
  userId: string,
  payload: Partial<Pick<User, "first_name" | "last_name" | "student_id" | "department" | "level">>,
): Promise<User> {
  const { data } = await apiClient.patch(`/admin/users/${userId}`, payload);
  return data;
}

export async function setUserRole(userId: string, role: UserRole): Promise<User> {
  const { data } = await apiClient.patch(`/admin/users/${userId}/role`, { role });
  return data;
}

export async function setUserSuspended(userId: string, isSuspended: boolean): Promise<User> {
  const { data } = await apiClient.patch(`/admin/users/${userId}/suspension`, { is_suspended: isSuspended });
  return data;
}

export async function enrollUser(userId: string, courseId: string): Promise<void> {
  await apiClient.post(`/admin/users/${userId}/enrollments`, { course_id: courseId });
}

export async function unenrollUser(userId: string, courseId: string): Promise<void> {
  await apiClient.delete(`/admin/users/${userId}/enrollments/${courseId}`);
}

// ---- courses (edit, archive and delete reuse /courses endpoints)

export async function getAdminCourses(
  params: PageParams & { state?: "all" | "active" | "archived" },
): Promise<Paginated<AdminCourse>> {
  const { data } = await apiClient.get("/admin/courses", { params: clean(params) });
  return data;
}

export async function createCourseFor(payload: CreateCoursePayload & { owner_email: string }): Promise<{ id: string }> {
  const { data } = await apiClient.post("/admin/courses", payload);
  return data;
}

export async function transferCourse(courseId: string, email: string, keepPrevious: boolean): Promise<void> {
  await apiClient.patch(`/admin/courses/${courseId}/owner`, { email, keep_previous_as_co_lecturer: keepPrevious });
}

// ---- materials (re-index and delete reuse /materials endpoints)

export async function getAdminMaterials(
  params: PageParams & { status?: MaterialStatus | ""; course_id?: string },
): Promise<Paginated<AdminMaterial>> {
  const { data } = await apiClient.get("/admin/materials", { params: clean(params) });
  return data;
}

export async function getAdminDrafts(): Promise<AdminDraft[]> {
  const { data } = await apiClient.get("/admin/drafts");
  return data;
}

// ---- AI conversations

export async function getConversations(
  params: PageParams & { filter?: ConversationFilter; course_id?: string },
): Promise<Paginated<AdminConversation>> {
  const { data } = await apiClient.get("/admin/conversations", { params: clean(params) });
  return data;
}

export async function deleteConversation(messageId: string): Promise<void> {
  await apiClient.delete(`/admin/conversations/${messageId}`);
}

// ---- published content (edit and delete reuse /faqs and /announcements endpoints)

export async function getAdminFaqs(params: PageParams & { course_id?: string }): Promise<Paginated<AdminFaq>> {
  const { data } = await apiClient.get("/admin/faqs", { params: clean(params) });
  return data;
}

export async function getAdminAnnouncements(params: PageParams & { course_id?: string }): Promise<Paginated<AdminAnnouncement>> {
  const { data } = await apiClient.get("/admin/announcements", { params: clean(params) });
  return data;
}

// ---- broadcast and audit

export async function sendBroadcast(payload: BroadcastPayload): Promise<{ sent: number }> {
  const { data } = await apiClient.post("/admin/broadcast", clean(payload));
  return data;
}

export async function getAuditLogs(params: { page?: number; action?: string; actor?: string }): Promise<Paginated<AuditLog>> {
  const { data } = await apiClient.get("/admin/audit-logs", { params: clean(params) });
  return data;
}
