import { MessageSquare, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useChat } from "../../hooks/useChat";
import ChatInput from "./ChatInput";
import ChatMessageBubble from "./ChatMessageBubble";

interface ChatWidgetProps {
  courseId: string;
  courseName: string;
}

export default function ChatWidget({ courseId, courseName }: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { messages, isLoading, sendMessage, submitFeedback } = useChat(courseId);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-lg transition-transform hover:scale-105 hover:bg-primary-dark"
      >
        <MessageSquare className="h-6 w-6" />
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[500px] sm:w-[380px] sm:rounded-xl sm:border sm:border-gray-200 sm:shadow-2xl">
      <div className="flex items-center justify-between bg-primary px-4 py-3 text-white sm:rounded-t-xl">
        <div>
          <p className="text-sm font-semibold">Course Assistant</p>
          <p className="text-xs opacity-80">{courseName}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsOpen(false)}
            className="rounded-lg p-1 transition-colors hover:bg-white/20"
          >
            <Minimize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center text-gray-400">
            <MessageSquare className="mb-2 h-8 w-8" />
            <p className="text-sm">Ask a question about this course</p>
            <p className="mt-1 text-xs">
              I'll find the answer in your lecture materials
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <ChatMessageBubble
            key={msg.id}
            role={msg.role}
            content={msg.content}
            sources={msg.sources}
            no_results={msg.no_results}
            feedback={msg.feedback}
            onFeedback={
              msg.role === "bot" && msg.messageId
                ? (value) => submitFeedback(msg.messageId!, value)
                : undefined
            }
          />
        ))}

        {isLoading && (
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-200">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
            <div className="rounded-lg bg-gray-100 px-4 py-3">
              <p className="text-sm text-gray-500">Searching course materials...</p>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-gray-200 p-3 pb-safe">
        <ChatInput onSend={sendMessage} disabled={isLoading} />
      </div>
    </div>
  );
}
