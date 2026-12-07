export interface Announcement {
  id: string;
  course_id: string;
  course_code: string;
  title: string;
  body: string;
  pinned: boolean;
  author_id: string;
  author_name: string;
  created_at: string;
  updated_at: string;
}

export interface Faq {
  id: string;
  course_id: string;
  question: string;
  answer: string;
  author_name: string;
  hit_count: number;
  created_at: string;
  updated_at: string;
}

export interface ReviewItem {
  key: string;
  question: string;
  count: number;
  reason: "unanswered" | "downvoted";
  last_asked_at: string;
  message_ids: string[];
  sample_answer: string;
  feedback_comments: string[];
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  created_at: string;
}
