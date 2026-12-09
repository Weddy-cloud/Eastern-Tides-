import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteConversation, getConversations } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { FilterPills, SearchBox, Toolbar } from "../../components/cms/CmsKit";
import Badge, { CourseCode } from "../../components/ui/Badge";
import { IconButton } from "../../components/ui/Button";
import Markdown from "../../components/ui/Markdown";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useConfirm } from "../../hooks/useConfirm";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePageParam, useQueryParam } from "../../hooks/useQueryParam";
import { useToast } from "../../hooks/useToast";
import { cn, timeAgo } from "../../lib/utils";
import type { AdminConversation, ConversationFilter } from "../../types/admin";

const LIMIT = 25;
const FILTERS: { id: ConversationFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needs_review", label: "Flagged for review" },
  { id: "downvoted", label: "Downvoted" },
  { id: "unanswered", label: "No answer found" },
  { id: "verified", label: "Answered from FAQ" },
];

function Row({ m, onDelete }: { m: AdminConversation; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-4 py-3">
      <div className="flex items-start gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="min-w-0 flex-1 text-left">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <CourseCode code={m.course_code || "—"} />
            <span className="font-medium">{m.question}</span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>{m.user_name || m.user_email || "Deleted user"}</span>
            <span>·</span>
            <span>{timeAgo(m.created_at)}</span>
            {m.no_results && <Badge tone="warn">No answer</Badge>}
            {m.verified && <Badge tone="ok">FAQ</Badge>}
            {m.needs_review && <Badge tone="sun">Needs review</Badge>}
            {m.lecturer_reply && <Badge tone="tide">Lecturer replied</Badge>}
            {m.feedback === 1 && <ThumbsUp className="h-3.5 w-3.5 text-ok" aria-label="Helpful" />}
            {m.feedback === -1 && <ThumbsDown className="h-3.5 w-3.5 text-bad" aria-label="Not helpful" />}
          </p>
        </button>
        <IconButton label={open ? "Collapse" : "Show answer"} onClick={() => setOpen((o) => !o)}>
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </IconButton>
        <IconButton label="Delete" className="hover:text-bad" onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
        </IconButton>
      </div>
      {open && (
        <div className="mt-3 space-y-3 border-l-2 border-line pl-4">
          <div className="prose-answer text-sm">{m.answer ? <Markdown text={m.answer} /> : <p className="text-muted">No answer was given.</p>}</div>
          {m.feedback_comment && (
            <p className="text-sm">
              <span className="eyebrow mr-2">Student feedback</span>
              {m.feedback_comment}
            </p>
          )}
          {m.lecturer_reply && (
            <p className="text-sm">
              <span className="eyebrow mr-2">Lecturer reply</span>
              {m.lecturer_reply}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

export default function CmsConversationsPage() {
  useDocumentTitle("AI conversations · Admin CMS");
  const [search, setSearch] = useQueryParam("q");
  const [filter, setFilter] = useQueryParam("filter", "all");
  const [page, setPage] = usePageParam();
  const debounced = useDebounced(search);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-conversations", { search: debounced, filter, page }],
    queryFn: () => getConversations({ search: debounced, filter: filter as ConversationFilter, page, limit: LIMIT }),
    placeholderData: (p) => p,
  });
  const remove = useMutation({
    mutationFn: deleteConversation,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-conversations"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Admin CMS"
        title="AI conversations"
        description="Questions students asked the course assistant and what it answered. Lecturers resolve flagged ones from their course's review inbox."
      />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search questions and answers" />
      </Toolbar>
      <div className="mb-4">
        <FilterPills options={FILTERS} value={filter as ConversationFilter} onChange={setFilter} />
      </div>
      {isLoading ? (
        <SkeletonRows />
      ) : (
        <>
          <p className="mb-2 text-xs text-muted">{data?.total.toLocaleString()} messages</p>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {data?.items.map((m) => (
              <Row
                key={m.id}
                m={m}
                onDelete={async () => {
                  if (await confirm({ title: "Delete this message?", body: "It's removed from the student's history and from course insights.", confirmLabel: "Delete", danger: true }))
                    remove.mutate(m.id);
                }}
              />
            ))}
            {!data?.items.length && <li className="px-4 py-10 text-center text-sm text-muted">Nothing here.</li>}
          </ul>
          <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}
