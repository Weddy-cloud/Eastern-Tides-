import { useState } from "react";
import { askQuestion, submitFeedback as apiFeedback } from "../api/chat";
import type { ChatResponse, ChatSource } from "../types/chat";

interface Message {
  id: string;
  role: "user" | "bot";
  content: string;
  sources?: ChatSource[];
  no_results?: boolean;
  messageId?: string;
  feedback?: number | null;
}

export function useChat(courseId: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = async (question: string) => {
    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const response: ChatResponse = await askQuestion(courseId, question);
      const botMsg: Message = {
        id: `bot-${Date.now()}`,
        role: "bot",
        content: response.answer,
        sources: response.sources,
        no_results: response.no_results,
        messageId: response.message_id,
        feedback: null,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      const errorMsg: Message = {
        id: `error-${Date.now()}`,
        role: "bot",
        content: "Sorry, something went wrong. Please try again.",
        no_results: true,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const submitFeedback = async (messageId: string, value: number) => {
    try {
      await apiFeedback(courseId, messageId, value);
      setMessages((prev) =>
        prev.map((m) =>
          m.messageId === messageId ? { ...m, feedback: value } : m
        ),
      );
    } catch {
      // silently fail
    }
  };

  const clearMessages = () => setMessages([]);

  return { messages, isLoading, sendMessage, clearMessages, submitFeedback };
}
