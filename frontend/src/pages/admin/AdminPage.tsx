import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../api/client";
import { getAuditLogs, getPlatformStats, getUsers, setUserRole, setUserSuspended } from "../../api/users";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";

import { Select } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import Tabs, { type TabDef } from "../../components/ui/Tabs";

import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useDebounced } from "../../hooks/useDebounced";
import { timeAgo } from "../../lib/utils";
import type { User, UserRole } from "../../types/user";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";
import { useTabParam } from "../../hooks/useTabParam";

type Tab = "overview" | "users" | "audit";
const TABS: TabDef<Tab>[] = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "People" },
  { id: "audit", label: "Audit log" },
];

function Overview() {
  const { data } = useQuery({ queryKey: ["admin-stats"], queryFn: getPlatformStats, refetchInterval: 60_000 });
  if (!data) return <SkeletonRows />;
  const items: [string, number, string?][] = [
    ["People", data.users, `${data.students} students · ${data.lecturers} lecturers`],
    ["Active this week", data.active_users_last_7d],
    ["Courses", data.courses],
    ["Materials", data.materials, data.failed_materials ? `${data.failed_materials} failed to index` : "All indexed"],
    ["Questions asked", data.questions],
    ["Questions this week", data.questions_last_7d, `${data.unanswered_last_7d} unanswered`],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {items.map(([label, value, hint]) => (
        <div key={label} className="rounded-lg border border-line bg-surface p-5">
          <p className="eyebrow">{label}</p>
          <p className="mt-1.5 font-serif text-3xl leading-none">{value.toLocaleString()}</p>
          {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
        </div>
      ))}
    </div>
  );
}

function People() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const debounced = useDebounced(search);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: me } = useCurrentUser();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users", debounced, role, page],
    queryFn: () => getUsers({ search: debounced, role, page, limit: 25 }),
    placeholderData: (p) => p,
  });

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) => setUserRole(id, role),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(`${u.email} is now ${u.role === "admin" ? "an" : "a"} ${u.role}.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const suspend = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) => setUserSuspended(id, value),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onRole = async (u: User, next: UserRole) => {
    if (next === u.role) return;
    if (await confirm({ title: `Make ${u.email} ${next === "admin" ? "an" : "a"} ${next}?`, body: next === "admin" ? "Admins can manage every course and every account." : undefined, confirmLabel: "Change role" }))
      changeRole.mutate({ id: u.id, role: next });
  };

  return (
    <div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, email or student ID"
            className="h-9 w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-sm focus:border-tide focus:outline-none"
          />
        </div>
        <Select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Role">
          <option value="">All roles</option>
          <option value="student">Students</option>
          <option value="lecturer">Lecturers</option>
          <option value="admin">Admins</option>
        </Select>
      </div>

      {isLoading ? (
        <SkeletonRows />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-2.5 font-medium">Person</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Last active</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {data?.items.map((u) => (
                  <tr key={u.id} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-2">
                        {[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}
                        {u.is_suspended && <Badge tone="bad">Suspended</Badge>}
                      </span>
                      <span className="block text-xs text-muted">{u.email}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <Select
                        value={u.role}
                        disabled={u.id === me?.id}
                        onChange={(e) => onRole(u, e.target.value as UserRole)}
                        className="h-8 w-32 text-xs"
                        aria-label={`Role for ${u.email}`}
                      >
                        <option value="student">Student</option>
                        <option value="lecturer">Lecturer</option>
                        <option value="admin">Admin</option>
                      </Select>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted">{u.last_seen_at ? timeAgo(u.last_seen_at) : "Never"}</td>
                    <td className="px-4 py-2.5 text-right">
                      {u.id !== me?.id && (
                        <Button variant="ghost" size="sm" onClick={() => suspend.mutate({ id: u.id, value: !u.is_suspended })}>
                          {u.is_suspended ? "Reinstate" : "Suspend"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / 25)) : 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}

function Audit() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ["audit", page], queryFn: () => getAuditLogs(page) });
  if (isLoading) return <SkeletonRows />;
  return (
    <div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
        {data?.map((l) => (
          <li key={l.id} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[9rem_12rem_minmax(0,1fr)]">
            <span className="font-mono text-xs text-muted">{timeAgo(l.created_at)}</span>
            <span className="font-mono text-xs">{l.action}</span>
            <span className="truncate text-xs text-ink-2">
              {l.actor_email}
              {Object.keys(l.details).length > 0 && <span className="text-muted"> · {JSON.stringify(l.details)}</span>}
            </span>
          </li>
        ))}
        {!data?.length && <li className="px-4 py-8 text-center text-sm text-muted">No activity yet.</li>}
      </ul>
      <Pagination page={page} totalPages={data && data.length === 50 ? page + 1 : page} onChange={setPage} />
    </div>
  );
}

export default function AdminPage() {
  useDocumentTitle("Platform admin");
  const [tab, setTab] = useTabParam(TABS, "overview");
  return (
    <div>
      <PageHeader eyebrow="Administration" title="Platform" description="People, roles, and a record of who changed what." />
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-8" />
      {tab === "overview" && <Overview />}
      {tab === "users" && <People />}
      {tab === "audit" && <Audit />}
    </div>
  );
}
