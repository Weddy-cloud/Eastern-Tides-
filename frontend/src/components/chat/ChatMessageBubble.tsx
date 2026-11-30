import { Bot, ThumbsDown, ThumbsUp, User } from "lucide-react";
import type { ChatSource } from "../../types/chat";
import { cn } from "../../lib/utils";
import CitationLink from "./CitationLink";

interface ChatMessageBubbleProps {
  role: "user" | "bot";
  content: string;
  sources?: ChatSource[];
  no_results?: boolean;
  feedback?: number | null;
  onFeedback?: (value: number) => void;
}

export default function ChatMessageBubble({
  role,
  content,
  sources,
  no_results,
  feedback,
  onFeedback,
}: ChatMessageBubbleProps) {
  return (
    <div className={`flex gap-3 ${role === "user" ? "flex-row-reverse" : ""}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          role === "user" ? "bg-primary text-white" : "bg-gray-200 text-gray-600"
        }`}
      >
        {role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      <div
        className={`max-w-[80%] rounded-lg px-4 py-3 ${
          role === "user"
            ? "bg-primary text-white"
            : no_results
              ? "border border-amber-200 bg-amber-50 text-gray-800"
              : "bg-gray-100 text-gray-800"
        }`}
      >
        <p className="whitespace-pre-wrap text-sm">{content}</p>

        {sources && sources.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sources.map((source) => (
              <CitationLink key={source.material_id} source={source} />
            ))}
          </div>
        )}

        {role === "bot" && onFeedback && (
          <div className="mt-2 flex items-center gap-1 border-t border-gray-200/50 pt-2">
            <span className="mr-1 text-xs text-gray-400">Helpful?</span>
            <button
              onClick={() => onFeedback(1)}
              className={cn(
                "rounded p-1 transition-colors",
                feedback === 1
                  ? "bg-green-100 text-green-600"
                  : "text-gray-400 hover:bg-gray-200 hover:text-gray-600",
              )}
              aria-label="Thumbs up"
            >
              <ThumbsUp className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onFeedback(-1)}
              className={cn(
                "rounded p-1 transition-colors",
                feedback === -1
                  ? "bg-red-100 text-red-600"
                  : "text-gray-400 hover:bg-gray-200 hover:text-gray-600",
              )}
              aria-label="Thumbs down"
            >
              <ThumbsDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
