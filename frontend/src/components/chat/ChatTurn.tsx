import { AlertTriangle, BadgeCheck, FileText, MessageSquareReply, Mic, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import type { Turn } from "../../hooks/useChat";
import { cn } from "../../lib/utils";

import Markdown from "../ui/Markdown";
import ListenButton from "../voice/ListenButton";
import { useOpenSource } from "../../hooks/useOpenSource";
import { useSpeechPlayer } from "../../hooks/useSpeech";

function SourceList({ turn }: { turn: Turn }) {
  const open = useOpenSource();
  const used = new Set([...turn.answer.matchAll(/\[(\d{1,2})\]/g)].map((m) => Number(m[1])));
  const shown = turn.citations.filter((c) => used.size === 0 || used.has(c.index));
  if (!shown.length || turn.noResults) return null;
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="eyebrow mb-2">Sources</p>
      <ol className="space-y-1">
        {shown.map((c) => (
          <li key={c.index}>
            <button
              onClick={() => open({ url: c.file_url, page: c.page, title: c.material_title, snippet: c.snippet })}
              className="group flex w-full items-baseline gap-2 rounded-md px-1.5 py-1 text-left text-[0.8125rem] hover:bg-paper"
            >
              <span className="font-mono text-[0.6875rem] text-sun-ink">[{c.index}]</span>
              <FileText className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-muted" />
              <span className="min-w-0 flex-1 truncate text-ink-2 group-hover:text-ink">{c.material_title}</span>
              <span className="shrink-0 font-mono text-[0.6875rem] text-muted">p. {c.page}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Feedback({ turn, onRate }: { turn: Turn; onRate: (value: number, comment?: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [comment, setComment] = useState("");
  if (!turn.messageId) return null;
  return (
    <div>
      <div className="flex items-center gap-1 text-muted">
        <span className="mr-1 text-xs">Was this helpful?</span>
        <button
          onClick={() => onRate(1)}
          aria-label="Helpful"
          aria-pressed={turn.feedback === 1}
          className={cn("rounded p-1.5 hover:bg-ink/5", turn.feedback === 1 && "bg-ok-soft text-ok")}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            if (turn.feedback === -1) onRate(-1);
            else setAsking(true);
          }}
          aria-label="Not helpful"
          aria-pressed={turn.feedback === -1}
          className={cn("rounded p-1.5 hover:bg-ink/5", turn.feedback === -1 && "bg-bad-soft text-bad")}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
        </button>
      </div>
      {asking && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onRate(-1, comment.trim() || undefined);
            setAsking(false);
          }}
        >
          <input
            autoFocus
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 500))}
            placeholder="What was wrong? (optional, shared with your lecturer)"
            className="h-8 flex-1 rounded-md border border-line-strong px-2.5 text-xs focus:border-tide focus:outline-none"
          />
          <button type="submit" className="h-8 rounded-md bg-ink px-3 text-xs text-paper">
            Send
          </button>
        </form>
      )}
    </div>
  );
}

export default function ChatTurn({
  turn,
  onRate,
  onRetry,
}: {
  turn: Turn;
  onRate: (value: number, comment?: string) => void;
  onRetry: () => void;
}) {
  const pending = turn.status === "searching" || (turn.status === "writing" && !turn.answer);
  const speaking = useSpeechPlayer().ownerId === turn.id;
  return (
    <article className="space-y-3">
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-lg rounded-br-sm bg-ink px-4 py-2.5 text-[0.9375rem] leading-relaxed whitespace-pre-wrap text-paper">
          {turn.viaVoice && (
            <Mic className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px opacity-60" aria-label="Asked by voice" />
          )}
          {turn.question}
        </p>
      </div>

      <div
        className={cn(
          "rounded-lg border bg-surface px-4 py-3.5 sm:px-5",
          turn.noResults ? "border-warn/30 bg-warn-soft/40" : "border-line",
        )}
      >
        {turn.verified && !turn.noResults && (
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-sm bg-tide-soft px-2 py-1 text-xs font-medium text-tide-ink">
            <BadgeCheck className="h-3.5 w-3.5" /> Includes a lecturer-verified answer
          </p>
        )}

        {pending ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <span className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-tide" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-tide [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-tide [animation-delay:300ms]" />
            </span>
            {turn.status === "searching" ? "Searching your course materials…" : "Reading the sources…"}
          </p>
        ) : turn.status === "error" ? (
          <div className="flex items-start gap-2 text-sm text-bad">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{turn.error}</p>
              <button onClick={onRetry} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline">
                <RotateCcw className="h-3 w-3" /> Try again
              </button>
            </div>
          </div>
        ) : (
          <>
            <Markdown text={turn.answer} citations={turn.citations} />
            {turn.status === "writing" && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-tide align-middle" />}
            {turn.status === "stopped" && <p className="mt-2 text-xs text-muted">Stopped.</p>}
          </>
        )}

        {turn.lecturerReply && (
          <div className="mt-4 rounded-md border-l-2 border-tide bg-tide-soft/60 px-3 py-2.5">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-tide-ink">
              <MessageSquareReply className="h-3.5 w-3.5" /> Your lecturer replied
            </p>
            <p className="text-sm whitespace-pre-wrap text-ink-2">{turn.lecturerReply}</p>
          </div>
        )}

        {turn.status === "done" && <SourceList turn={turn} />}
        {(turn.status === "done" || speaking) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {turn.status === "done" ? <Feedback turn={turn} onRate={onRate} /> : <span />}
            <ListenButton id={turn.id} text={turn.answer} />
          </div>
        )}
      </div>
    </article>
  );
}
