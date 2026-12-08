import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getMaterialSummary } from "../../api/materials";
import { errorMessage } from "../../api/client";
import { cn } from "../../lib/utils";
import type { Material } from "../../types/material";

import { Dialog } from "../ui/Dialog";
import Skeleton from "../ui/Skeleton";
import { useOpenSource } from "../../hooks/useOpenSource";

function PageRef({ material, page }: { material: Material; page: number | null }) {
  const open = useOpenSource();
  if (!page) return null;
  return (
    <button
      onClick={() => open({ url: material.file_url, page, title: material.title })}
      className="ml-1 font-mono text-[0.6875rem] text-sun-ink hover:underline"
    >
      p.{page}
    </button>
  );
}

function Flashcard({ term, definition }: { term: string; definition: string }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <button
      onClick={() => setFlipped((f) => !f)}
      className={cn(
        "flex min-h-24 w-full flex-col justify-center rounded-md border px-3 py-3 text-left transition-colors",
        flipped ? "border-tide/30 bg-tide-soft" : "border-line bg-surface hover:border-line-strong",
      )}
      aria-label={flipped ? `${term}: ${definition}` : `Reveal definition of ${term}`}
    >
      {flipped ? (
        <span className="text-[0.8125rem] leading-snug text-ink-2">{definition}</span>
      ) : (
        <>
          <span className="font-serif text-base leading-snug">{term}</span>
          <span className="mt-1 text-[0.6875rem] text-muted">Tap to reveal</span>
        </>
      )}
    </button>
  );
}

export default function StudyGuideDialog({ material, onClose }: { material: Material | null; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["summary", material?.id],
    queryFn: () => getMaterialSummary(material!.id),
    enabled: !!material,
    staleTime: Infinity,
  });

  return (
    <Dialog open={!!material} onClose={onClose} title="Study guide" description={material?.title} size="lg">
      {isLoading ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">Reading the material and writing your guide. This takes a few seconds the first time.</p>
          <Skeleton className="h-20" />
          <Skeleton className="h-32" />
        </div>
      ) : error ? (
        <p className="text-sm text-bad">{errorMessage(error)}</p>
      ) : data && material ? (
        <div className="space-y-6">
          <section>
            <p className="eyebrow mb-2">Overview</p>
            <p className="text-[0.9375rem] leading-relaxed text-ink-2">{data.overview}</p>
          </section>
          {data.key_points.length > 0 && (
            <section>
              <p className="eyebrow mb-2">Key points</p>
              <ol className="space-y-2">
                {data.key_points.map((p, i) => (
                  <li key={i} className="flex gap-3 text-sm leading-relaxed text-ink-2">
                    <span className="font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                    <span>
                      {p.point}
                      <PageRef material={material} page={p.page} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {data.key_terms.length > 0 && (
            <section>
              <p className="eyebrow mb-2">Key terms · flashcards</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.key_terms.map((t) => (
                  <Flashcard key={t.term} term={t.term} definition={t.definition} />
                ))}
              </div>
            </section>
          )}
          <p className="text-[0.6875rem] text-muted">Generated from the material by AI. Always check against the original.</p>
        </div>
      ) : null}
    </Dialog>
  );
}
