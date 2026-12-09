import { useQuery } from "@tanstack/react-query";
import { getAuditLogs } from "../../api/admin";
import { SearchBox, Toolbar } from "../../components/cms/CmsKit";
import { Select } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePageParam, useQueryParam } from "../../hooks/useQueryParam";
import { formatDate, timeAgo } from "../../lib/utils";

const LIMIT = 50;
const AREAS = [
  ["", "All areas"],
  ["user.", "People"],
  ["course.", "Courses"],
  ["material", "Materials"],
  ["faq.", "FAQs"],
  ["announcement.", "Announcements"],
  ["discussion.", "Community"],
  ["chat.", "AI conversations"],
  ["review.", "Review inbox"],
  ["notification.", "Broadcasts"],
] as const;

export default function CmsAuditPage() {
  useDocumentTitle("Audit log · Admin CMS");
  const [actor, setActor] = useQueryParam("actor");
  const [action, setAction] = useQueryParam("action");
  const [page, setPage] = usePageParam();
  const debounced = useDebounced(actor);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-audit", { page, action, actor: debounced }],
    queryFn: () => getAuditLogs({ page, action, actor: debounced }),
    placeholderData: (p) => p,
  });

  return (
    <div>
      <PageHeader eyebrow="Admin CMS" title="Audit log" description="Who changed what, and when. Destructive and permission-changing actions are recorded here." />
      <Toolbar>
        <SearchBox value={actor} onChange={setActor} placeholder="Filter by who did it (email)" />
        <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Area" className="sm:w-44">
          {AREAS.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </Select>
      </Toolbar>
      {isLoading ? (
        <SkeletonRows />
      ) : (
        <>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {data?.items.map((l) => (
              <li key={l.id} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[8rem_13rem_minmax(0,1fr)]">
                <span className="font-mono text-xs text-muted" title={formatDate(l.created_at)}>
                  {timeAgo(l.created_at)}
                </span>
                <span className="font-mono text-xs">{l.action}</span>
                <span className="min-w-0 text-xs break-words text-ink-2">
                  {l.actor_email}
                  {Object.keys(l.details).length > 0 && <span className="text-muted"> · {JSON.stringify(l.details)}</span>}
                </span>
              </li>
            ))}
            {!data?.items.length && <li className="px-4 py-10 text-center text-sm text-muted">No matching activity.</li>}
          </ul>
          <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}
