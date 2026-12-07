export type MaterialType = "slides" | "past_question" | "notes" | "other";
export type MaterialStatus = "queued" | "processing" | "ready" | "failed";

export interface Material {
  id: string;
  course_id: string;
  title: string;
  type: MaterialType;
  week: number | null;
  description: string;
  file_url: string;
  file_name: string;
  file_size: number;
  page_count: number;
  chunk_count: number;
  uploaded_by: string;
  status: MaterialStatus;
  is_indexed: boolean;
  index_error: string | null;
  /** "structured": the assistant uses lecturer-approved sections; "pdf": the PDF's pages. */
  content_source: "structured" | "pdf";
  section_count: number;
  summary: string;
  created_at: string;
  updated_at: string;
}

export interface UploadMaterialPayload {
  title: string;
  type: MaterialType;
  week?: number | null;
  description?: string;
  file: File;
}

export type UpdateMaterialPayload = Partial<Pick<Material, "title" | "type" | "week" | "description">>;

export interface MaterialSummary {
  material_id: string;
  overview: string;
  key_points: { point: string; page: number | null }[];
  key_terms: { term: string; definition: string; page: number | null }[];
  created_at: string;
}

export const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  slides: "Slides",
  notes: "Notes",
  past_question: "Past question",
  other: "Other",
};
