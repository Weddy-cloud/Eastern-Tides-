import { ExternalLink, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { pageUrl } from "../../lib/utils";
import { IconButton } from "../ui/Button";

export interface SourceRef {
  url: string;
  title: string;
  page?: number | null;
  snippet?: string;
}

const SourceContext = createContext<(s: SourceRef) => void>(() => {});

export function useOpenSource() {
  return useContext(SourceContext);
}

/** A side panel that shows a cited PDF at the right page, so students never lose the conversation. */
export function SourceViewerProvider({ children }: { children: ReactNode }) {
  const [source, setSource] = useState<SourceRef | null>(null);
  const close = useCallback(() => setSource(null), []);

  useEffect(() => {
    if (!source) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [source, close]);

  const open = useCallback((s: SourceRef) => {
    // Phones render PDFs in iframes poorly; hand them to the native viewer.
    if (window.matchMedia("(max-width: 767px)").matches) {
      window.open(pageUrl(s.url, s.page), "_blank", "noopener,noreferrer");
      return;
    }
    setSource(s);
  }, []);

  return (
    <SourceContext.Provider value={open}>
      {children}
      {source &&
        createPortal(
          <aside
            aria-label="Source document"
            className="fixed inset-y-0 right-0 z-[80] flex w-[min(720px,52vw)] animate-slide-in flex-col border-l border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="eyebrow">Source{source.page ? ` · page ${source.page}` : ""}</p>
                <p className="truncate text-sm font-medium">{source.title}</p>
              </div>
              <a
                href={pageUrl(source.url, source.page)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
                title="Open in new tab"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              <IconButton label="Close source" onClick={close}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            {source.snippet && (
              <blockquote className="border-b border-line bg-sun-soft/50 px-4 py-3 text-[0.8125rem] leading-relaxed text-ink-2">
                <span className="eyebrow mb-1 block text-[#8a4b0f]">Matched passage</span>
                <span className="line-clamp-4">{source.snippet}</span>
              </blockquote>
            )}
            <iframe
              key={`${source.url}-${source.page}`}
              src={pageUrl(source.url, source.page)}
              title={source.title}
              className="w-full flex-1 bg-paper"
            />
          </aside>,
          document.body,
        )}
    </SourceContext.Provider>
  );
}
