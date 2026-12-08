import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Citation } from "../../types/chat";
import { useOpenSource } from "../../hooks/useOpenSource";

function CitationChip({ citation }: { citation: Citation }) {
  const open = useOpenSource();
  return (
    <button
      type="button"
      onClick={() =>
        open({ url: citation.file_url, page: citation.page, title: citation.material_title, snippet: citation.snippet })
      }
      title={`${citation.material_title}, page ${citation.page}`}
      className="mx-0.5 inline-flex -translate-y-px items-center rounded-sm bg-sun-soft px-1 align-baseline font-mono text-[0.6875rem] font-medium text-sun-ink transition-colors hover:bg-sun hover:text-on-accent"
    >
      {citation.index}
    </button>
  );
}

function Markdown({ text, citations = [] }: { text: string; citations?: Citation[] }) {
  const byIndex = new Map(citations.map((c) => [c.index, c]));
  const linked = citations.length
    ? text.replace(/\[(\d{1,2})\](?!\()/g, (m, n) => (byIndex.has(Number(n)) ? `[${n}](#cite-${n})` : m))
    : text;

  const components: Components = {
    a({ href, children }) {
      if (href?.startsWith("#cite-")) {
        const c = byIndex.get(Number(href.slice(6)));
        if (c) return <CitationChip citation={c} />;
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-tide underline underline-offset-2">
          {children}
        </a>
      );
    },
  };

  return (
    <div className="prose-answer">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {linked}
      </ReactMarkdown>
    </div>
  );
}

export default memo(Markdown);
