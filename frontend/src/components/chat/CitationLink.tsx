import { FileText } from "lucide-react";
import type { ChatSource } from "../../types/chat";

interface CitationLinkProps {
  source: ChatSource;
}

export default function CitationLink({ source }: CitationLinkProps) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {source.pages.map((page) => (
        <a
          key={page}
          href={`${source.file_url}#page=${page}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-xs font-medium text-primary shadow-sm transition-colors hover:bg-white"
          title={`${source.material_title}, Page ${page}`}
        >
          <FileText className="h-3 w-3" />
          {source.material_title}, p.{page}
        </a>
      ))}
    </span>
  );
}
