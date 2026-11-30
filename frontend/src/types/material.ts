export type MaterialType = "slides" | "past_question" | "notes" | "other";

export interface Material {
  id: string;
  course_id: string;
  title: string;
  type: MaterialType;
  file_url: string;
  file_name: string;
  file_size: number;
  page_count: number;
  uploaded_by: string;
  is_indexed: boolean;
  index_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface UploadMaterialPayload {
  title: string;
  type: MaterialType;
  file: File;
}
