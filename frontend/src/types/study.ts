export type Difficulty = "easy" | "medium" | "hard";

export interface QuizQuestion {
  question: string;
  options: string[];
  page: number | null;
  answer_index?: number;
  explanation?: string;
  selected_index?: number | null;
  correct?: boolean;
}

export interface Quiz {
  id: string;
  course_id: string;
  material_id: string;
  material_title: string;
  file_url: string;
  difficulty: Difficulty;
  questions: QuizQuestion[];
  submitted: boolean;
  score: number | null;
  total: number;
  created_at: string;
  submitted_at: string | null;
}

export interface QuizHistoryItem {
  id: string;
  course_id: string;
  course_code: string;
  material_title: string;
  score: number | null;
  total: number;
  submitted: boolean;
  created_at: string;
}

export interface ActivityDay {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  questions: number;
  quizzes: number;
}

export interface RevisitItem {
  material_id: string;
  course_id: string;
  course_code: string;
  material_title: string;
  quiz_id: string;
  score_pct: number;
}

export interface StudentProgress {
  quizzes_taken: number;
  average_score_pct: number | null;
  questions_asked: number;
  recent_quizzes: QuizHistoryItem[];
  /** The last 12 weeks, oldest first, ending today. */
  activity: ActivityDay[];
  active_days: number;
  current_streak: number;
  longest_streak: number;
  to_revisit: RevisitItem[];
}
