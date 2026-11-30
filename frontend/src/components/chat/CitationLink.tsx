import { FileText } from "lucide-react";
import type { ChatSource } from "../../types/chat";

interface CitationLinkProps {
  source: ChatSource;
}

export default function CitationLink({ source }: CitationLinkProps) {
  const pageLabel =
    source.pages.length === 1
      ? `p.${source.pages[0]}`
      : `pp.${source.pages[0]}-${source.pages[source.pages.length - 1]}`;

  return (
    <a
      href={source.file_url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-xs font-medium text-primary shadow-sm transition-colors hover:bg-white"
      title={`${source.material_title}, ${pageLabel}`}
    >
      <FileText className="h-3 w-3" />
      {source.material_title}, {pageLabel}
    </a>
  );
}
