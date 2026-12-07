import type { Announcement, AppNotification, Faq, ReviewItem } from "../types/community";
import apiClient from "./client";

export async function getAnnouncements(courseId: string): Promise<Announcement[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/announcements`);
  return data;
}

export async function getAnnouncementFeed(limit = 8): Promise<Announcement[]> {
  const { data } = await apiClient.get("/announcements/feed", { params: { limit } });
  return data;
}

export async function createAnnouncement(
  courseId: string,
  payload: { title: string; body: string; pinned: boolean },
): Promise<Announcement> {
  const { data } = await apiClient.post(`/courses/${courseId}/announcements`, payload);
  return data;
}

export async function updateAnnouncement(
  id: string,
  payload: Partial<{ title: string; body: string; pinned: boolean }>,
): Promise<Announcement> {
  const { data } = await apiClient.patch(`/announcements/${id}`, payload);
  return data;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await apiClient.delete(`/announcements/${id}`);
}

export async function getFaqs(courseId: string): Promise<Faq[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/faqs`);
  return data;
}

export async function createFaq(courseId: string, payload: { question: string; answer: string }): Promise<Faq> {
  const { data } = await apiClient.post(`/courses/${courseId}/faqs`, payload);
  return data;
}

export async function updateFaq(id: string, payload: Partial<{ question: string; answer: string }>): Promise<Faq> {
  const { data } = await apiClient.patch(`/faqs/${id}`, payload);
  return data;
}

export async function deleteFaq(id: string): Promise<void> {
  await apiClient.delete(`/faqs/${id}`);
}

export async function getReviewInbox(courseId: string): Promise<ReviewItem[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/review`);
  return data;
}

export async function resolveReview(
  courseId: string,
  payload: { message_ids: string[]; answer?: string; publish_to_faq: boolean; question?: string },
): Promise<{ resolved: number; notified: number; faq_id: string | null }> {
  const { data } = await apiClient.post(`/courses/${courseId}/review/resolve`, payload);
  return data;
}

export async function getNotifications(): Promise<{ items: AppNotification[]; unread_count: number }> {
  const { data } = await apiClient.get("/notifications", { params: { limit: 20 } });
  return data;
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiClient.post(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.post("/notifications/read-all");
}
