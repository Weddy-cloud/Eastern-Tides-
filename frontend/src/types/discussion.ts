import type { UserRole } from "./user";

export type DiscussionSort = "active" | "newest" | "votes" | "unanswered";
export type Vote = -1 | 0 | 1;

export interface DiscussionAuthor {
  name: string;
  role: UserRole;
  reputation: number;
  anonymous: boolean;
}

export interface QuestionSummary {
  id: string;
  title: string;
  excerpt: string;
  tags: string[];
  course_id: string | null;
  course_code: string;
  author: DiscussionAuthor;
  score: number;
  answer_count: number;
  view_count: number;
  has_accepted: boolean;
  has_staff_answer: boolean;
  is_closed: boolean;
  is_mine: boolean;
  last_activity_at: string;
  created_at: string;
}

export interface Answer {
  id: string;
  question_id: string;
  body: string;
  author: DiscussionAuthor;
  score: number;
  my_vote: Vote;
  is_accepted: boolean;
  is_mine: boolean;
  can_edit: boolean;
  created_at: string;
  edited_at: string | null;
}

export interface QuestionDetail extends QuestionSummary {
  body: string;
  my_vote: Vote;
  can_edit: boolean;
  can_accept: boolean;
  can_moderate: boolean;
  close_reason: string;
  edited_at: string | null;
  answers: Answer[];
}

export interface QuestionFilters {
  search?: string;
  course_id?: string;
  tag?: string;
  sort?: DiscussionSort;
  mine?: boolean;
  page?: number;
  limit?: number;
}

export interface NewQuestion {
  title: string;
  body: string;
  tags: string[];
  course_id?: string | null;
  anonymous: boolean;
}

export interface DiscussionStats {
  total: number;
  unanswered: number;
  mine: number;
}
