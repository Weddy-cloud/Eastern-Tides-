import type { Difficulty, Quiz, StudentProgress } from "../types/study";
import apiClient from "./client";

export async function createQuiz(payload: {
  material_id: string;
  num_questions: number;
  difficulty: Difficulty;
  page_from?: number;
  page_to?: number;
}): Promise<Quiz> {
  const { data } = await apiClient.post("/quizzes", payload, { timeout: 120_000 });
  return data;
}

export async function getQuiz(quizId: string): Promise<Quiz> {
  const { data } = await apiClient.get(`/quizzes/${quizId}`);
  return data;
}

export async function submitQuiz(quizId: string, answers: (number | null)[]): Promise<Quiz> {
  const { data } = await apiClient.post(`/quizzes/${quizId}/submit`, { answers });
  return data;
}

export async function getProgress(courseId?: string): Promise<StudentProgress> {
  // Minutes ahead of UTC, so days and streaks follow the student's own midnight.
  const tz_offset = -new Date().getTimezoneOffset();
  const { data } = await apiClient.get("/me/progress", {
    params: { tz_offset, ...(courseId ? { course_id: courseId } : {}) },
  });
  return data;
}
