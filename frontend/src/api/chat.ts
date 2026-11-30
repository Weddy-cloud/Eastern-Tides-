import type {
  AnalyticsData,
  AssignmentSearchResponse,
  ChatMessage,
  ChatResponse,
} from "../types/chat";
import apiClient from "./client";

export async function askQuestion(
  courseId: string,
  question: string,
): Promise<ChatResponse> {
  const { data } = await apiClient.post(`/courses/${courseId}/chat`, {
    question,
  });
  return data;
}

export async function getChatHistory(
  courseId: string,
  page = 1,
  limit = 20,
): Promise<ChatMessage[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/chat/history`, {
    params: { page, limit },
  });
  return data;
}

export async function submitFeedback(
  courseId: string,
  messageId: string,
  feedback: number,
): Promise<void> {
  await apiClient.patch(`/courses/${courseId}/chat/${messageId}/feedback`, {
    feedback,
  });
}

export async function searchAssignment(
  courseId: string,
  question: string,
): Promise<AssignmentSearchResponse> {
  const { data } = await apiClient.post(
    `/courses/${courseId}/assignments/search`,
    { question },
  );
  return data;
}

export async function getAnalytics(
  courseId: string,
): Promise<AnalyticsData> {
  const { data } = await apiClient.get(`/courses/${courseId}/chat/analytics`);
  return data;
}
