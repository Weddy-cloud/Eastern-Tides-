import { Bot, User } from "lucide-react";
import type { ChatSource } from "../../types/chat";
import CitationLink from "./CitationLink";

interface ChatMessageBubbleProps {
  role: "user" | "bot";
  content: string;
  sources?: ChatSource[];
  no_results?: boolean;
}

export default function ChatMessageBubble({
  role,
  content,
  sources,
  no_results,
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
      </div>
    </div>
  );
}
