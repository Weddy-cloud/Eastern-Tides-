import type { Material, UploadMaterialPayload } from "../types/material";
import apiClient from "./client";

export async function getMaterials(
  courseId: string,
  type?: string,
): Promise<Material[]> {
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
): Promise<Material> {
  const formData = new FormData();
  formData.append("file", payload.file);
  formData.append("title", payload.title);
  formData.append("type", payload.type);
  const { data } = await apiClient.post(
    `/courses/${courseId}/materials`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return data;
}

export async function deleteMaterial(materialId: string): Promise<void> {
  await apiClient.delete(`/materials/${materialId}`);
}

export async function getDownloadUrl(materialId: string): Promise<string> {
  const { data } = await apiClient.get(`/materials/${materialId}/download`);
  return data.url;
}
