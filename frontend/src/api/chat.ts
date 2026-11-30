import type { ChatMessage, ChatResponse } from "../types/chat";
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
