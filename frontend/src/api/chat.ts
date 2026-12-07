import type {
  AnalyticsData,
  AssignmentSearchResponse,
  ChatMessage,
  ChatSession,
  Citation,
} from "../types/chat";
import apiClient, { API_URL, ApiError, getAuthToken } from "./client";

export async function getChatHistory(
  courseId: string,
  opts: { sessionId?: string; page?: number; limit?: number } = {},
): Promise<ChatMessage[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/chat/history`, {
    params: { session_id: opts.sessionId, page: opts.page ?? 1, limit: opts.limit ?? 50 },
  });
  return data;
}

export async function getChatSessions(courseId: string): Promise<ChatSession[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/chat/sessions`);
  return data;
}

export async function deleteChatSession(courseId: string, sessionId: string): Promise<void> {
  await apiClient.delete(`/courses/${courseId}/chat/sessions/${sessionId}`);
}

export async function submitFeedback(
  courseId: string,
  messageId: string,
  feedback: number,
  comment?: string,
): Promise<void> {
  await apiClient.patch(`/courses/${courseId}/chat/${messageId}/feedback`, { feedback, comment });
}

export async function searchAssignment(courseId: string, question: string): Promise<AssignmentSearchResponse> {
  const { data } = await apiClient.post(`/courses/${courseId}/assignments/search`, { question });
  return data;
}

export async function getAnalytics(courseId: string, days = 30): Promise<AnalyticsData> {
  const { data } = await apiClient.get(`/courses/${courseId}/chat/analytics`, { params: { days } });
  return data;
}

export interface StreamHandlers {
  onStatus?: (stage: "searching" | "writing") => void;
  onMeta?: (meta: { citations: Citation[]; verified: boolean }) => void;
  onToken?: (text: string) => void;
  onDone?: (done: { message_id: string; answer: string; no_results: boolean; verified: boolean }) => void;
}

/** POST + Server-Sent Events. EventSource can't send a body or auth header, so parse the stream by hand. */
export async function streamQuestion(
  courseId: string,
  body: { question: string; session_id: string; material_ids?: string[] },
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const token = await getAuthToken();
  const res = await fetch(`${API_URL}/api/v1/courses/${courseId}/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    let detail = "Couldn't reach the assistant.";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(detail, res.status);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const dispatch = (raw: string) => {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of raw.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (!dataLines.length) return;
    const data = JSON.parse(dataLines.join("\n"));
    switch (event) {
      case "status":
        handlers.onStatus?.(data.stage);
        break;
      case "meta":
        handlers.onMeta?.(data);
        break;
      case "token":
        handlers.onToken?.(data.t);
        break;
      case "done":
        handlers.onDone?.(data);
        break;
      case "error":
        throw new ApiError(data.detail || "The assistant failed to answer.", 503);
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      dispatch(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");
    }
  }
  if (buffer.trim()) dispatch(buffer);
}
