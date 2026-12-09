import type { User } from "../types/user";
import apiClient from "./client";

export async function getMe(): Promise<User> {
  const { data } = await apiClient.get("/auth/me");
  return data;
}

export async function updateMe(
  payload: Partial<Pick<User, "first_name" | "last_name" | "student_id" | "department" | "level">>,
): Promise<User> {
  const { data } = await apiClient.patch("/auth/me", payload);
  return data;
}

export async function exportMyData(): Promise<Blob> {
  const { data } = await apiClient.get("/auth/me/export", { responseType: "blob" });
  return data;
}
