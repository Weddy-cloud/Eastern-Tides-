import type {
  Material,
  MaterialSummary,
  UpdateMaterialPayload,
  UploadMaterialPayload,
} from "../types/material";
import apiClient from "./client";

export async function getMaterials(courseId: string, type?: string): Promise<Material[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/materials`, {
    params: type ? { type } : undefined,
  });
  return data;
}

export async function getMaterial(materialId: string): Promise<Material> {
  const { data } = await apiClient.get(`/materials/${materialId}`);
  return data;
}

export async function uploadMaterial(
  courseId: string,
  payload: UploadMaterialPayload,
  onProgress?: (pct: number) => void,
): Promise<Material> {
  const form = new FormData();
  form.append("file", payload.file);
  form.append("title", payload.title);
  form.append("type", payload.type);
  if (payload.week !== undefined && payload.week !== null) form.append("week", String(payload.week));
  if (payload.description) form.append("description", payload.description);
  const { data } = await apiClient.post(`/courses/${courseId}/materials`, form, {
    timeout: 5 * 60_000,
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
    },
  });
  return data;
}

export async function updateMaterial(materialId: string, payload: UpdateMaterialPayload): Promise<Material> {
  const { data } = await apiClient.patch(`/materials/${materialId}`, payload);
  return data;
}

export async function reindexMaterial(materialId: string): Promise<Material> {
  const { data } = await apiClient.post(`/materials/${materialId}/reindex`);
  return data;
}

export async function deleteMaterial(materialId: string): Promise<void> {
  await apiClient.delete(`/materials/${materialId}`);
}

export async function getMaterialSummary(materialId: string): Promise<MaterialSummary> {
  const { data } = await apiClient.get(`/materials/${materialId}/summary`, { timeout: 120_000 });
  return data;
}
