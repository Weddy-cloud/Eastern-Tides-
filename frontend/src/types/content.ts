import type { MaterialType } from "./material";

export interface KeyTerm {
  term: string;
  definition: string;
}

export interface ContentSection {
  title: string;
  summary: string;
  content: string;
  key_points: string[];
  key_terms: KeyTerm[];
  page_start: number | null;
  page_end: number | null;
}

export interface StructuredContent {
  summary: string;
  learning_objectives: string[];
  sections: ContentSection[];
}

export type DraftStatus = "processing" | "review" | "failed" | "approving";

export interface DraftSummary {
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
  status: DraftStatus;
  error: string | null;
  progress: { done: number; total: number };
  warnings: string[];
  section_count: number;
  uploaded_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface Draft extends DraftSummary {
  content: StructuredContent | null;
}

export interface DraftMetaUpdate {
  title?: string;
  type?: MaterialType;
  week?: number | null;
  description?: string;
  content?: StructuredContent;
}

export interface SectionWithId extends ContentSection {
  id: string;
  order: number;
}

export interface MaterialContent {
  material_id: string;
  course_id: string;
  title: string;
  type: MaterialType;
  week: number | null;
  file_url: string;
  status: string;
  summary: string;
  learning_objectives: string[];
  sections: SectionWithId[];
  approved_by_name: string;
  approved_at: string | null;
}

export interface OutlineMaterial {
  material_id: string;
  title: string;
  type: MaterialType;
  week: number | null;
  summary: string;
  sections: { id: string; order: number; title: string; summary: string; page_start: number | null }[];
}
