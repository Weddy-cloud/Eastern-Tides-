export interface ChatSource {
  material_id: string;
  material_title: string;
  file_name: string;
  file_url: string;
  pages: number[];
}

export interface Citation {
  index: number;
  material_id: string;
  material_title: string;
  file_name: string;
  file_url: string;
  page: number;
  snippet: string;
  score: number;
}

export interface ChatMessage {
  id: string;
  question: string;
  answer: string;
  sources: ChatSource[];
  citations: Citation[];
  no_results: boolean;
  verified: boolean;
  session_id: string | null;
  created_at: string;
  feedback: number | null;
  lecturer_reply: string | null;
}

export interface ChatSession {
  session_id: string;
  title: string;
  message_count: number;
  last_message_at: string;
}

export interface ChatResponse {
  answer: string;
  sources: ChatSource[];
  citations: Citation[];
  no_results: boolean;
  verified: boolean;
  message_id: string;
}

export interface AssignmentSource {
  material_id: string;
  material_title: string;
  file_name: string;
  file_url: string;
  pages: number[];
  best_page: number | null;
  relevance_score: number;
  snippet: string;
}

export interface AssignmentSearchResponse {
  query: string;
  sources: AssignmentSource[];
  no_results: boolean;
}

export interface AnalyticsData {
  total_questions: number;
  unanswered_count: number;
  positive_feedback: number;
  negative_feedback: number;
  active_students: number;
  enrolled_students: number;
  open_review_count: number;
  faq_hits: number;
  top_topics: { topic: string; count: number }[];
  material_usage: { material_id: string; material_title: string; citation_count: number }[];
  daily: { date: string; questions: number; unanswered: number }[];
}
