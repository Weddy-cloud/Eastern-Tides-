import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { getChatHistory, streamQuestion, submitFeedback } from "../api/chat";
import { errorMessage } from "../api/client";
import { newId } from "../lib/utils";
import type { Citation } from "../types/chat";

export interface Turn {
  id: string;
  question: string;
  answer: string;
  citations: Citation[];
  status: "searching" | "writing" | "done" | "error" | "stopped";
  messageId?: string;
  verified?: boolean;
  noResults?: boolean;
  feedback?: number | null;
  lecturerReply?: string | null;
  error?: string;
  /** Asked by voice in this session. */
  viaVoice?: boolean;
}

export function useChat(courseId: string) {
  const [sessionId, setSessionId] = useState<string>(() => newId());
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loadingSession, setLoadingSession] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const qc = useQueryClient();

  const patch = useCallback((id: string, update: Partial<Turn> | ((t: Turn) => Partial<Turn>)) => {
    setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, ...(typeof update === "function" ? update(t) : update) } : t)));
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const isBusy = turns.some((t) => t.status === "searching" || t.status === "writing");

  const send = useCallback(
    async (question: string, materialIds?: string[], opts: { viaVoice?: boolean } = {}) => {
      const id = newId();
      setTurns((prev) => [...prev, { id, question, answer: "", citations: [], status: "searching", viaVoice: opts.viaVoice }]);
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        await streamQuestion(
          courseId,
          { question, session_id: sessionId, material_ids: materialIds?.length ? materialIds : undefined },
          {
            onStatus: (stage) => patch(id, { status: stage }),
            onMeta: (meta) => patch(id, { citations: meta.citations }),
            onToken: (text) => patch(id, (t) => ({ answer: t.answer + text, status: "writing" })),
            onDone: (done) =>
              patch(id, {
                status: "done",
                answer: done.answer,
                messageId: done.message_id,
                noResults: done.no_results,
                verified: done.verified,
              }),
          },
          controller.signal,
        );
        qc.invalidateQueries({ queryKey: ["chat-sessions", courseId] });
      } catch (err) {
        if (controller.signal.aborted) {
          patch(id, { status: "stopped" });
        } else {
          patch(id, { status: "error", error: errorMessage(err, "The assistant couldn't answer. Try again.") });
        }
      } finally {
        abortRef.current = null;
      }
    },
    [courseId, sessionId, patch, qc],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const retry = useCallback(
    (turn: Turn) => {
      setTurns((prev) => prev.filter((t) => t.id !== turn.id));
      send(turn.question, undefined, { viaVoice: turn.viaVoice });
    },
    [send],
  );

  const rate = useCallback(
    async (turn: Turn, value: number, comment?: string) => {
      if (!turn.messageId) return;
      const next = turn.feedback === value && !comment ? 0 : value;
      patch(turn.id, { feedback: next || null });
      try {
        await submitFeedback(courseId, turn.messageId, next, comment);
      } catch {
        patch(turn.id, { feedback: turn.feedback ?? null });
      }
    },
    [courseId, patch],
  );

  const newSession = useCallback(() => {
    abortRef.current?.abort();
    setSessionId(newId());
    setTurns([]);
  }, []);

  const openSession = useCallback(
    async (id: string) => {
      abortRef.current?.abort();
      setSessionId(id);
      setLoadingSession(true);
      try {
        const history = await getChatHistory(courseId, { sessionId: id, limit: 100 });
        setTurns(
          history.reverse().map((m) => ({
            id: m.id,
            question: m.question,
            answer: m.answer,
            citations: m.citations ?? [],
            status: "done",
            messageId: m.id,
            verified: m.verified,
            noResults: m.no_results,
            feedback: m.feedback,
            lecturerReply: m.lecturer_reply,
          })),
        );
      } finally {
        setLoadingSession(false);
      }
    },
    [courseId],
  );

  return { sessionId, turns, isBusy, loadingSession, send, stop, retry, rate, newSession, openSession };
}
