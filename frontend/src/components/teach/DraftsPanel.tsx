import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, Loader2, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { discardDraft, getDrafts } from "../../api/content";
import { formatFileSize, pluralize, timeAgo } from "../../lib/utils";
import type { DraftSummary } from "../../types/content";
import { MATERIAL_TYPE_LABELS } from "../../types/material";
import Badge from "../ui/Badge";
import { ButtonLink, IconButton } from "../ui/Button";

import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";

function DraftStatus({ d }: { d: DraftSummary }) {
  if (d.status === "review")
    return <Badge tone="sun">Ready for review · {pluralize(d.section_count, "section")}</Badge>;
  if (d.status === "failed")
    return (
      <Badge tone="bad">
        <AlertCircle className="h-3 w-3" /> Failed
      </Badge>
    );
  const { done, total } = d.progress;
  return (
    <Badge tone="tide">
      <Loader2 className="h-3 w-3 animate-spin" /> {d.status === "approving" ? "Publishing" : total ? `Organising ${done}/${total}` : "Reading PDF"}
    </Badge>
  );
}

/** Uploads waiting for the lecturer: still processing, ready for review, or failed. */
export default function DraftsPanel({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: drafts } = useQuery({
    queryKey: ["drafts", courseId],
    queryFn: () => getDrafts(courseId),
    refetchInterval: (q) => (q.state.data?.some((d) => d.status === "processing" || d.status === "approving") ? 3000 : false),
  });

  const discard = useMutation({
    mutationFn: discardDraft,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["drafts", courseId] });
      toast.success("Draft discarded.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!drafts?.length) return null;
  const ready = drafts.filter((d) => d.status === "review").length;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="font-sans text-sm font-semibold">Waiting for your review ({drafts.length})</h3>
        {ready > 0 && <span className="text-xs text-sun-ink">Students can't see these until you approve them</span>}
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-sun/40 bg-surface">
        {drafts.map((d) => {
          const href = `/lecturer/courses/${courseId}/drafts/${d.id}`;
          return (
            <li key={d.id} className="flex items-center gap-3 px-4 py-3">
              <Link to={href} className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium hover:text-tide">{d.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <Badge>{MATERIAL_TYPE_LABELS[d.type]}</Badge>
                  {d.week != null && <span>Week {d.week}</span>}
                  {d.page_count > 0 && <span>{d.page_count} pp</span>}
                  <span>{formatFileSize(d.file_size)}</span>
                  <span>uploaded {timeAgo(d.created_at)}</span>
                  <DraftStatus d={d} />
                </span>
                {d.status === "failed" && d.error && <span className="mt-1 block text-xs text-bad">{d.error}</span>}
              </Link>
              <div className="flex shrink-0 items-center gap-1">
                {d.status === "review" && (
                  <ButtonLink to={href} size="sm">
                    Review <ArrowRight className="h-3.5 w-3.5" />
                  </ButtonLink>
                )}
                {d.status === "failed" && (
                  <ButtonLink to={href} size="sm" variant="secondary">
                    Details
                  </ButtonLink>
                )}
                {d.status !== "approving" && (
                  <IconButton
                    label="Discard"
                    className="hover:text-bad"
                    onClick={async () => {
                      if (
                        await confirm({
                          title: `Discard "${d.title}"?`,
                          body: "The uploaded PDF and any generated content are deleted. Nothing was published.",
                          confirmLabel: "Discard",
                          danger: true,
                        })
                      )
                        discard.mutate(d.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
