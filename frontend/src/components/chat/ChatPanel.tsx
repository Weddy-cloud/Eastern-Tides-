import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, MessageSquarePlus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { deleteChatSession, getChatSessions } from "../../api/chat";
import { useChat } from "../../hooks/useChat";
import { cn, timeAgo } from "../../lib/utils";
import type { Course } from "../../types/course";
import type { Material } from "../../types/material";
import { IconButton } from "../ui/Button";
import { Select } from "../ui/Field";
import ChatComposer from "./ChatComposer";
import ChatTurn from "./ChatTurn";

function starterQuestions(materials: Material[]): string[] {
  const ready = materials.filter((m) => m.status === "ready");
  const picks = [
    ready[0] && `Summarise the key ideas in "${ready[0].title}"`,
    ready[1] && `What should I understand before reading "${ready[1].title}"?`,
    "Which topics come up most across the past questions?",
    "Explain the hardest concept in this course simply, with an example",
  ];
  return picks.filter(Boolean).slice(0, 4) as string[];
}

export default function ChatPanel({ course, materials }: { course: Course; materials: Material[] }) {
  const chat = useChat(course.id);
  const [focus, setFocus] = useState<string>("");
  const [showHistory, setShowHistory] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();

  const { data: sessions } = useQuery({
    queryKey: ["chat-sessions", course.id],
    queryFn: () => getChatSessions(course.id),
  });

  const removeSession = useMutation({
    mutationFn: (sid: string) => deleteChatSession(course.id, sid),
    onSuccess: (_, sid) => {
      qc.invalidateQueries({ queryKey: ["chat-sessions", course.id] });
      if (sid === chat.sessionId) chat.newSession();
    },
  });

  const lastTurn = chat.turns[chat.turns.length - 1];
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.turns.length, lastTurn?.status]);

  const readyMaterials = useMemo(() => materials.filter((m) => m.status === "ready"), [materials]);
  const starters = useMemo(() => starterQuestions(materials), [materials]);
  const send = (q: string) => chat.send(q, focus ? [focus] : undefined);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <section className="flex min-h-[60vh] flex-col">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            Answer from
            <Select value={focus} onChange={(e) => setFocus(e.target.value)} className="h-8 w-auto max-w-[16rem] text-xs">
              <option value="">All course materials</option>
              {readyMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
          </label>
          <div className="ml-auto flex gap-1">
            <IconButton label="Conversation history" onClick={() => setShowHistory((s) => !s)} className="lg:hidden">
              <History className="h-4 w-4" />
            </IconButton>
            <IconButton label="New conversation" onClick={chat.newSession} disabled={!chat.turns.length}>
              <MessageSquarePlus className="h-4 w-4" />
            </IconButton>
          </div>
        </div>

        <div className="flex-1 space-y-6">
          {chat.loadingSession ? (
            <p className="py-10 text-center text-sm text-muted">Loading conversation…</p>
          ) : chat.turns.length === 0 ? (
            <div className="py-6">
              <h2 className="text-2xl">What are you trying to understand?</h2>
              <p className="mt-2 max-w-xl text-sm text-muted">
                Answers come only from {course.code}'s uploaded materials, and every claim links to the page it came from.
                Questions it can't answer are passed to your lecturer.
              </p>
              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                {starters.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="rounded-md border border-line bg-surface px-3.5 py-3 text-left text-sm text-ink-2 transition-colors hover:border-tide/40 hover:text-ink"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            chat.turns.map((t) => (
              <ChatTurn key={t.id} turn={t} onRate={(v, c) => chat.rate(t, v, c)} onRetry={() => chat.retry(t)} />
            ))
          )}
          <div ref={endRef} />
        </div>

        <div className="sticky bottom-0 mt-6 bg-gradient-to-t from-paper from-70% to-transparent pt-4 pb-4">
          <ChatComposer onSend={send} onStop={chat.stop} busy={chat.isBusy} autoFocus />
          <p className="mt-2 text-center text-[0.6875rem] text-muted">
            The assistant can make mistakes. Check the cited page before relying on an answer.
          </p>
        </div>
      </section>

      <aside className={cn("lg:block", showHistory ? "block" : "hidden")}>
        <p className="eyebrow mb-2">Past conversations</p>
        {!sessions?.length ? (
          <p className="text-xs text-muted">Your conversations for this course will appear here.</p>
        ) : (
          <ul className="space-y-0.5">
            {sessions.map((s) => (
              <li key={s.session_id} className="group flex items-center">
                <button
                  onClick={() => {
                    chat.openSession(s.session_id);
                    setShowHistory(false);
                  }}
                  className={cn(
                    "min-w-0 flex-1 rounded-md px-2 py-1.5 text-left",
                    s.session_id === chat.sessionId ? "bg-ink/[0.06]" : "hover:bg-ink/[0.04]",
                  )}
                >
                  <span className="block truncate text-[0.8125rem] text-ink-2">{s.title}</span>
                  <span className="font-mono text-[0.625rem] text-muted">
                    {timeAgo(s.last_message_at)} · {s.message_count}
                  </span>
                </button>
                <IconButton
                  label="Delete conversation"
                  onClick={() => removeSession.mutate(s.session_id)}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
