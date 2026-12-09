import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getUsers, setUserRole, setUserSuspended } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { DataTable, SearchBox, Toolbar } from "../../components/cms/CmsKit";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { Select } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import Pagination from "../../components/ui/Pagination";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useConfirm } from "../../hooks/useConfirm";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePageParam, useQueryParam } from "../../hooks/useQueryParam";
import { useToast } from "../../hooks/useToast";
import { timeAgo } from "../../lib/utils";
import type { User, UserRole } from "../../types/user";

const LIMIT = 25;

export default function CmsUsersPage() {
  useDocumentTitle("People · Admin CMS");
  const [search, setSearch] = useQueryParam("q");
  const [role, setRole] = useQueryParam("role");
  const [state, setState] = useQueryParam("status");
  const [page, setPage] = usePageParam();
  const debounced = useDebounced(search);
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: me } = useCurrentUser();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users", debounced, role, state, page],
    queryFn: () =>
      getUsers({ search: debounced, role, page, limit: LIMIT, suspended: state === "suspended" ? true : state === "active" ? false : undefined }),
    placeholderData: (p) => p,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) => setUserRole(id, role),
    onSuccess: (u) => {
      refresh();
      toast.success(`${u.email} is now ${u.role === "admin" ? "an" : "a"} ${u.role}.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const suspend = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) => setUserSuspended(id, value),
    onSuccess: (u) => {
      refresh();
      toast.success(u.is_suspended ? `${u.email} is suspended.` : `${u.email} is reinstated.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onRole = async (u: User, next: UserRole) => {
    if (next === u.role) return;
    const ok = await confirm({
      title: `Make ${u.email} ${next === "admin" ? "an" : "a"} ${next}?`,
      body: next === "admin" ? "Admins can manage every course and every account, and can open this CMS." : undefined,
      confirmLabel: "Change role",
    });
    if (ok) changeRole.mutate({ id: u.id, role: next });
  };

  const onSuspend = async (u: User) => {
    if (!u.is_suspended) {
      const ok = await confirm({
        title: `Suspend ${u.email}?`,
        body: "They'll be signed out of the API immediately and can't use the app until reinstated.",
        confirmLabel: "Suspend",
        danger: true,
      });
      if (!ok) return;
    }
    suspend.mutate({ id: u.id, value: !u.is_suspended });
  };

  return (
    <div>
      <PageHeader eyebrow="Admin CMS" title="People" description="Every account, its role and its access." />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, email or student ID" />
        <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role" className="sm:w-36">
          <option value="">All roles</option>
          <option value="student">Students</option>
          <option value="lecturer">Lecturers</option>
          <option value="admin">Admins</option>
        </Select>
        <Select value={state} onChange={(e) => setState(e.target.value)} aria-label="Status" className="sm:w-36">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </Select>
      </Toolbar>

      {isLoading ? (
        <SkeletonRows />
      ) : (
        <>
          <p className="mb-2 text-xs text-muted">{data?.total.toLocaleString()} accounts</p>
          <DataTable columns={["Person", "Role", "Student ID", "Joined", "Last active", ""]} empty={!data?.items.length}>
            {data?.items.map((u) => (
              <tr key={u.id}>
                <td>
                  <Link to={`/cms/users/${u.id}`} className="flex items-center gap-2 font-medium hover:text-tide hover:underline">
                    {[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}
                    {u.is_suspended && <Badge tone="bad">Suspended</Badge>}
                  </Link>
                  <span className="block text-xs text-muted">{u.email}</span>
                </td>
                <td>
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
                <td className="font-mono text-xs text-ink-2">{u.student_id || "—"}</td>
                <td className="text-xs text-muted">{timeAgo(u.created_at)}</td>
                <td className="text-xs text-muted">{u.last_seen_at ? timeAgo(u.last_seen_at) : "Never"}</td>
                <td className="text-right">
                  {u.id !== me?.id && (
                    <Button variant="ghost" size="sm" onClick={() => onSuspend(u)}>
                      {u.is_suspended ? "Reinstate" : "Suspend"}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
          <Pagination page={page} totalPages={data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1} onChange={setPage} />
        </>
      )}
    </div>
  );
}
