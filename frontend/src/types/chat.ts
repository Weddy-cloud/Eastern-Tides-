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
  feedback: number | null;
}

export interface AskPayload {
  question: string;
}

export interface ChatResponse {
  answer: string;
  sources: ChatSource[];
  no_results: boolean;
  message_id: string;
}

// Assignment Helper types

export interface AssignmentSource {
  material_id: string;
  material_title: string;
  file_name: string;
  file_url: string;
  pages: number[];
  relevance_score: number;
  snippet: string;
}

export interface AssignmentSearchResponse {
  query: string;
  sources: AssignmentSource[];
  no_results: boolean;
}

// Analytics types

export interface TopicStat {
  topic: string;
  count: number;
}

export interface MaterialUsageStat {
  material_id: string;
  material_title: string;
  citation_count: number;
}

export interface AnalyticsData {
  total_questions: number;
  unanswered_count: number;
  positive_feedback: number;
  negative_feedback: number;
  top_topics: TopicStat[];
  material_usage: MaterialUsageStat[];
}
