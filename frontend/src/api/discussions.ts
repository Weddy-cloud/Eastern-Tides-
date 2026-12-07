import type {
  Answer,
  DiscussionStats,
  NewQuestion,
  QuestionDetail,
  QuestionFilters,
  QuestionSummary,
  Vote,
} from "../types/discussion";
import type { Paginated } from "../types/user";
import apiClient from "./client";

const clean = (o: object) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== false && v !== null));

export async function getQuestions(filters: QuestionFilters): Promise<Paginated<QuestionSummary>> {
  const { data } = await apiClient.get("/discussions", { params: clean(filters) });
  return data;
}

export async function getDiscussionStats(courseId?: string): Promise<DiscussionStats> {
  const { data } = await apiClient.get("/discussions/stats", { params: clean({ course_id: courseId }) });
  return data;
}

export async function getPopularTags(courseId?: string): Promise<{ tag: string; count: number }[]> {
  const { data } = await apiClient.get("/discussions/tags", { params: clean({ course_id: courseId }) });
  return data;
}

export async function getSimilarQuestions(q: string, courseId?: string | null): Promise<QuestionSummary[]> {
  const { data } = await apiClient.get("/discussions/similar", { params: clean({ q, course_id: courseId }) });
  return data;
}

export async function askQuestion(payload: NewQuestion): Promise<QuestionDetail> {
  const { data } = await apiClient.post("/discussions", payload);
  return data;
}

export async function getQuestion(id: string): Promise<QuestionDetail> {
  const { data } = await apiClient.get(`/discussions/${id}`);
  return data;
}

export async function editQuestion(
  id: string,
  payload: Partial<Pick<NewQuestion, "title" | "body" | "tags">>,
): Promise<QuestionDetail> {
  const { data } = await apiClient.patch(`/discussions/${id}`, payload);
  return data;
}

export async function deleteQuestion(id: string): Promise<void> {
  await apiClient.delete(`/discussions/${id}`);
}

export async function closeQuestion(id: string, closed: boolean, reason = ""): Promise<QuestionDetail> {
  const { data } = await apiClient.post(`/discussions/${id}/close`, { closed, reason });
  return data;
}

export async function voteQuestion(id: string, value: Vote): Promise<{ score: number; my_vote: Vote }> {
  const { data } = await apiClient.post(`/discussions/${id}/vote`, { value });
  return data;
}

export async function postAnswer(questionId: string, body: string): Promise<Answer> {
  const { data } = await apiClient.post(`/discussions/${questionId}/answers`, { body });
  return data;
}

export async function editAnswer(id: string, body: string): Promise<Answer> {
  const { data } = await apiClient.patch(`/answers/${id}`, { body });
  return data;
}

export async function deleteAnswer(id: string): Promise<void> {
  await apiClient.delete(`/answers/${id}`);
}

export async function voteAnswer(id: string, value: Vote): Promise<{ score: number; my_vote: Vote }> {
  const { data } = await apiClient.post(`/answers/${id}/vote`, { value });
  return data;
}

export async function acceptAnswer(id: string): Promise<QuestionDetail> {
  const { data } = await apiClient.post(`/answers/${id}/accept`);
  return data;
}
