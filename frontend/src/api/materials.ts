import type {
  Material,
  MaterialSummary,
  UpdateMaterialPayload,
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
