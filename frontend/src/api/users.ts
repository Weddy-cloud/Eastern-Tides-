import type { User } from "../types/user";
import apiClient from "./client";

export async function getMe(): Promise<User> {
  const { data } = await apiClient.get("/auth/me");
  return data;
}
