import type { LecturerOverview } from "../types/lecturer";
import apiClient from "./client";

export async function getLecturerOverview(): Promise<LecturerOverview> {
  const { data } = await apiClient.get("/lecturer/overview");
  return data;
}
