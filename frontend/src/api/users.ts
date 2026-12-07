import type { AuditLog, Paginated, PlatformStats, User, UserRole } from "../types/user";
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

export async function getUsers(params: { search?: string; role?: string; page?: number; limit?: number }): Promise<Paginated<User>> {
  const { data } = await apiClient.get("/admin/users", {
    params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")),
  });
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

export async function getPlatformStats(): Promise<PlatformStats> {
  const { data } = await apiClient.get("/admin/stats");
  return data;
}

export async function getAuditLogs(page = 1): Promise<AuditLog[]> {
  const { data } = await apiClient.get("/admin/audit-logs", { params: { page } });
  return data;
}
