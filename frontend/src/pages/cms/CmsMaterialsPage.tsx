import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FileText, RefreshCw, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { getAdminDrafts, getAdminMaterials } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { deleteMaterial, reindexMaterial } from "../../api/materials";
import { DataTable, SearchBox, Toolbar } from "../../components/cms/CmsKit";
import Badge, { CourseCode } from "../../components/ui/Badge";
import { ButtonLink, IconButton } from "../../components/ui/Button";
import { Select } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import Tabs, { type TabDef } from "../../components/ui/Tabs";
import { useConfirm } from "../../hooks/useConfirm";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePageParam, useQueryParam } from "../../hooks/useQueryParam";
import { useTabParam } from "../../hooks/useTabParam";
import { useToast } from "../../hooks/useToast";
import { timeAgo } from "../../lib/utils";
import type { AdminDraft, AdminMaterial } from "../../types/admin";
import { MATERIAL_TYPE_LABELS, type MaterialStatus } from "../../types/material";

const LIMIT = 25;
const STATUS_TONE = { ready: "ok", failed: "bad", queued: "warn", processing: "warn" } as const;
const DRAFT_TONE = { review: "sun", processing: "warn", approving: "warn", failed: "bad" } as const;

function Published() {
  const [search, setSearch] = useQueryParam("q");
  const [status, setStatus] = useQueryParam("status");
  const [page, setPage] = usePageParam();
  const debounced = useDebounced(search);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-materials", { search: debounced, status, page }],
    queryFn: () => getAdminMaterials({ search: debounced, status: status as MaterialStatus, page, limit: LIMIT }),
    placeholderData: (p) => p,
    // Keep polling while anything on screen is still being indexed.
    refetchInterval: (q) => (q.state.data?.items.some((m) => m.status === "queued" || m.status === "processing") ? 5000 : false),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-materials"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const reindex = useMutation({
    mutationFn: (m: AdminMaterial) => reindexMaterial(m.id),
    onSuccess: () => {
      refresh();
      toast.success("Re-indexing started.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (m: AdminMaterial) => deleteMaterial(m.id),
    onSuccess: () => {
      refresh();
      toast.success("Material deleted.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search title or file name" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="sm:w-40">
          <option value="">Any status</option>
          <option value="ready">Ready</option>
          <option value="processing">Processing</option>
          <option value="queued">Queued</option>
          <option value="failed">Failed</option>
        </Select>
      </Toolbar>
      {isLoading ? (
        <SkeletonRows />
      ) : (
        <>
          <DataTable columns={["Material", "Course", "Status", "Pages", "Uploaded", ""]} empty={!data?.items.length} minWidth="52rem">
            {data?.items.map((m) => (
              <tr key={m.id}>
                <td className="max-w-[22rem]">
                  <span className="block truncate font-medium">{m.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {MATERIAL_TYPE_LABELS[m.type] ?? m.type} · {m.file_name}
                  </span>
                  {m.status === "failed" && m.index_error && <span className="block text-xs text-bad">{m.index_error}</span>}
                </td>
                <td>
                  <Link to={`/lecturer/courses/${m.course_id}?tab=materials`} className="hover:underline">
                    <CourseCode code={m.course_code || "—"} />
                  </Link>
                </td>
                <td>
                  <Badge tone={STATUS_TONE[m.status] ?? "neutral"}>{m.status}</Badge>
                </td>
                <td className="font-mono text-xs">
                  {m.page_count} <span className="text-muted">/ {m.chunk_count} chunks</span>
                </td>
                <td className="text-xs text-muted">
                  {timeAgo(m.created_at)}
                  {m.uploaded_by_name && <span className="block">{m.uploaded_by_name}</span>}
                </td>
                <td>
                  <div className="flex justify-end gap-0.5">
                    <a
                      href={m.file_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open PDF"
                      title="Open PDF"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
                    >
                      <FileText className="h-4 w-4" />
                    </a>
                    <IconButton label="Re-index" onClick={() => reindex.mutate(m)} disabled={reindex.isPending || m.status === "processing"}>
                      <RefreshCw className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      label="Delete"
                      className="hover:text-bad"
                      onClick={async () => {
                        if (await confirm({ title: `Delete "${m.title}"?`, body: "The PDF, its sections and its AI index are removed.", confirmLabel: "Delete", danger: true }))
                          remove.mutate(m);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
          <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
        </>
      )}
    </>
  );
}

function Drafts() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-drafts"],
    queryFn: getAdminDrafts,
    refetchInterval: (q) => (q.state.data?.some((d: AdminDraft) => d.status === "processing") ? 5000 : false),
  });
  if (isLoading) return <SkeletonRows />;
  return (
    <>
      <p className="mb-4 text-sm text-muted">Uploads the AI has structured and that are waiting for a lecturer (or you) to approve before students see them.</p>
      <DataTable columns={["Draft", "Course", "Status", "Uploaded", ""]} empty={!data?.length}>
        {data?.map((d) => (
          <tr key={d.id}>
            <td className="font-medium">
              {d.title}
              {d.status === "failed" && d.error && <span className="block text-xs font-normal text-bad">{d.error}</span>}
            </td>
            <td>
              <CourseCode code={d.course_code || "—"} />
            </td>
            <td>
              <Badge tone={DRAFT_TONE[d.status] ?? "neutral"}>
                {d.status === "processing" && d.progress?.total ? `processing ${d.progress.done}/${d.progress.total}` : d.status}
              </Badge>
            </td>
            <td className="text-xs text-muted">
              {timeAgo(d.created_at)}
              {d.uploaded_by_name && <span className="block">{d.uploaded_by_name}</span>}
            </td>
            <td className="text-right">
              <ButtonLink to={`/lecturer/courses/${d.course_id}/drafts/${d.id}`} variant="ghost" size="sm">
                <ExternalLink className="h-3.5 w-3.5" /> Open
              </ButtonLink>
            </td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}

type Tab = "published" | "drafts";

export default function CmsMaterialsPage() {
  useDocumentTitle("Materials · Admin CMS");
  const { data: drafts } = useQuery({ queryKey: ["admin-drafts"], queryFn: getAdminDrafts });
  const tabs: TabDef<Tab>[] = [
    { id: "published", label: "Published" },
    { id: "drafts", label: "Drafts", count: drafts?.filter((d) => d.status === "review").length },
  ];
  const [tab, setTab] = useTabParam(tabs, "published");
  return (
    <div>
      <PageHeader eyebrow="Admin CMS" title="Materials" description="Every uploaded file across all courses, and its indexing status." />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-6" />
      {tab === "published" ? <Published /> : <Drafts />}
    </div>
  );
}
