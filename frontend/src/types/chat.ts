export interface ChatSource {
  material_id: string;
  material_title: string;
  file_name: string;
  file_url: string;
  pages: number[];
}

export interface ChatMessage {
  id: string;
  question: string;
  answer: string;
  sources: ChatSource[];
  no_results: boolean;
  created_at: string;
}

export interface AskPayload {
  question: string;
}

export interface ChatResponse {
  answer: string;
  sources: ChatSource[];
  no_results: boolean;
}
