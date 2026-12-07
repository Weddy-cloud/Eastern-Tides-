import type {
  Draft,
  DraftMetaUpdate,
  DraftSummary,
  MaterialContent,
  OutlineMaterial,
  StructuredContent,
} from "../types/content";
import type { Material, UploadMaterialPayload } from "../types/material";
import apiClient from "./client";

/** Upload a PDF for review. Nothing is published until the draft is approved. */
export async function uploadDraft(
  courseId: string,
  payload: UploadMaterialPayload,
  onProgress?: (pct: number) => void,
): Promise<Draft> {
  const form = new FormData();
  form.append("file", payload.file);
  form.append("title", payload.title);
  form.append("type", payload.type);
  if (payload.week !== undefined && payload.week !== null) form.append("week", String(payload.week));
  if (payload.description) form.append("description", payload.description);
  const { data } = await apiClient.post(`/courses/${courseId}/drafts`, form, {
    timeout: 5 * 60_000,
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
    },
  });
  return data;
}

export async function getDrafts(courseId: string): Promise<DraftSummary[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/drafts`);
  return data;
}

export async function getDraft(draftId: string): Promise<Draft> {
  const { data } = await apiClient.get(`/drafts/${draftId}`);
  return data;
}

export async function saveDraft(draftId: string, payload: DraftMetaUpdate): Promise<Draft> {
  const { data } = await apiClient.patch(`/drafts/${draftId}`, payload);
  return data;
}

export async function regenerateDraft(draftId: string): Promise<Draft> {
  const { data } = await apiClient.post(`/drafts/${draftId}/regenerate`);
  return data;
}

export async function approveDraft(draftId: string, payload?: DraftMetaUpdate): Promise<Material> {
  const { data } = await apiClient.post(`/drafts/${draftId}/approve`, payload ?? {});
  return data;
}

export async function discardDraft(draftId: string): Promise<void> {
  await apiClient.delete(`/drafts/${draftId}`);
}

export async function getCourseOutline(courseId: string): Promise<OutlineMaterial[]> {
  const { data } = await apiClient.get(`/courses/${courseId}/content`);
  return data;
}

export async function getMaterialContent(materialId: string): Promise<MaterialContent> {
  const { data } = await apiClient.get(`/materials/${materialId}/content`);
  return data;
}

export async function updateMaterialContent(materialId: string, content: StructuredContent): Promise<MaterialContent> {
  const { data } = await apiClient.put(`/materials/${materialId}/content`, content);
  return data;
}
