import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { enrollUser, getAdminCourses, getUserDetail, setUserRole, setUserSuspended, unenrollUser, updateUser } from "../../api/admin";
import { errorMessage } from "../../api/client";
import { StatCard } from "../../components/cms/CmsKit";
import Badge, { CourseCode } from "../../components/ui/Badge";
import Button, { IconButton } from "../../components/ui/Button";
import { Field, Input, Select } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import { SkeletonRows } from "../../components/ui/Skeleton";
import { useConfirm } from "../../hooks/useConfirm";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useDebounced } from "../../hooks/useDebounced";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import { formatDate, timeAgo } from "../../lib/utils";
import type { UserCourseLink } from "../../types/admin";
import type { User, UserRole } from "../../types/user";

type Profile = { first_name: string; last_name: string; student_id: string; department: string; level: string };

const toProfile = (u: User): Profile => ({
  first_name: u.first_name ?? "",
  last_name: u.last_name ?? "",
  student_id: u.student_id ?? "",
  department: u.department ?? "",
  level: u.level ? String(u.level) : "",
});

/** Keyed on the user, so it starts from fresh values when the user changes. */
function ProfileForm({ user, onSaved }: { user: User; onSaved: () => void }) {
  const [v, setV] = useState(() => toProfile(user));
  const toast = useToast();
  const save = useMutation({
    mutationFn: () =>
      updateUser(user.id, {
        first_name: v.first_name.trim(),
        last_name: v.last_name.trim(),
        student_id: v.student_id.trim() || null,
        department: v.department.trim() || null,
        level: v.level ? Number(v.level) : null,
      }),
    onSuccess: () => {
      toast.success("Profile saved.");
      onSaved();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const dirty = JSON.stringify(v) !== JSON.stringify(toProfile(user));

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Field label="First name">{(id) => <Input id={id} value={v.first_name} maxLength={80} onChange={set("first_name")} />}</Field>
      <Field label="Last name">{(id) => <Input id={id} value={v.last_name} maxLength={80} onChange={set("last_name")} />}</Field>
      <Field label="Student ID">{(id) => <Input id={id} value={v.student_id} maxLength={40} onChange={set("student_id")} />}</Field>
      <Field label="Department">{(id) => <Input id={id} value={v.department} maxLength={100} onChange={set("department")} />}</Field>
      <Field label="Level">
        {(id) => (
          <Select id={id} value={v.level} onChange={set("level")}>
            <option value="">Not set</option>
            {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="flex items-end justify-end">
        <Button type="submit" disabled={!dirty} loading={save.isPending}>
          Save profile
        </Button>
      </div>
    </form>
  );
}

function CourseList({ items, onRemove, emptyLabel }: { items: UserCourseLink[]; onRemove?: (c: UserCourseLink) => void; emptyLabel: string }) {
  if (!items.length) return <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{emptyLabel}</p>;
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
      {items.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
          <CourseCode code={c.code} />
          <Link to={`/lecturer/courses/${c.id}`} className="min-w-0 flex-1 truncate hover:underline">
            {c.title}
          </Link>
          {c.is_owner && <Badge tone="tide">Owner</Badge>}
          {c.is_archived && <Badge>Archived</Badge>}
          {onRemove && (
            <IconButton label={`Remove from ${c.code}`} onClick={() => onRemove(c)}>
              <X className="h-4 w-4" />
            </IconButton>
          )}
        </li>
      ))}
    </ul>
  );
}

function EnrollPicker({ userId, enrolledIds, onDone }: { userId: string; enrolledIds: string[]; onDone: () => void }) {
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search.trim());
  const toast = useToast();
  const { data } = useQuery({
    queryKey: ["admin-courses", { search: debounced, picker: true }],
    queryFn: () => getAdminCourses({ search: debounced, state: "active", limit: 8 }),
    enabled: debounced.length >= 2,
  });
  const enroll = useMutation({
    mutationFn: (courseId: string) => enrollUser(userId, courseId),
    onSuccess: () => {
      setSearch("");
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const options = (data?.items ?? []).filter((c) => !enrolledIds.includes(c.id));
  return (
    <div className="mt-3">
      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Enroll in a course: type a code or title" aria-label="Find a course to enroll in" />
      {debounced.length >= 2 && (
        <ul className="mt-1 divide-y divide-line rounded-md border border-line bg-surface">
          {options.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={enroll.isPending}
                onClick={() => enroll.mutate(c.id)}
                className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-ink/[0.04]"
              >
                <CourseCode code={c.code} />
                <span className="truncate">{c.title}</span>
              </button>
            </li>
          ))}
          {data && !options.length && <li className="px-3 py-2 text-sm text-muted">No matching courses.</li>}
        </ul>
      )}
    </div>
  );
}

export default function CmsUserDetailPage() {
  const { userId = "" } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: me } = useCurrentUser();
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-user", userId], queryFn: () => getUserDetail(userId) });
  const u = data?.user;
  const name = u ? [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email : null;
  useDocumentTitle(name ? `${name} · Admin CMS` : null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-user", userId] });
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };
  const onError = (e: unknown) => toast.error(errorMessage(e));

  const role = useMutation({ mutationFn: (r: UserRole) => setUserRole(userId, r), onSuccess: refresh, onError });
  const suspend = useMutation({ mutationFn: (v: boolean) => setUserSuspended(userId, v), onSuccess: refresh, onError });
  const unenroll = useMutation({ mutationFn: (courseId: string) => unenrollUser(userId, courseId), onSuccess: refresh, onError });

  if (isLoading) return <SkeletonRows />;
  if (error || !data || !u) return <p className="text-sm text-bad">{errorMessage(error, "User not found.")}</p>;
  const self = u.id === me?.id;

  return (
    <div>
      <PageHeader
        back={{ to: "/cms/users", label: "People" }}
        eyebrow={
          <span className="flex items-center gap-2">
            <span className="capitalize">{u.role}</span>
            {u.is_suspended && <Badge tone="bad">Suspended</Badge>}
          </span>
        }
        title={name}
        description={
          <>
            {u.email} · joined {formatDate(u.created_at)} · last active {u.last_seen_at ? timeAgo(u.last_seen_at) : "never"}
          </>
        }
        actions={
          !self && (
            <>
              <Select
                value={u.role}
                aria-label="Role"
                className="w-32"
                onChange={async (e) => {
                  const next = e.target.value as UserRole;
                  if (await confirm({ title: `Make ${u.email} ${next === "admin" ? "an" : "a"} ${next}?`, confirmLabel: "Change role" }))
                    role.mutate(next);
                }}
              >
                <option value="student">Student</option>
                <option value="lecturer">Lecturer</option>
                <option value="admin">Admin</option>
              </Select>
              <Button
                variant={u.is_suspended ? "secondary" : "danger"}
                loading={suspend.isPending}
                onClick={async () => {
                  if (u.is_suspended || (await confirm({ title: `Suspend ${u.email}?`, confirmLabel: "Suspend", danger: true })))
                    suspend.mutate(!u.is_suspended);
                }}
              >
                {u.is_suspended ? "Reinstate" : "Suspend"}
              </Button>
            </>
          )
        }
      />

      <div className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="AI questions" value={data.counts.messages} />
        <StatCard label="Quizzes" value={data.counts.quizzes} />
        <StatCard label="Community questions" value={data.counts.questions} />
        <StatCard label="Community answers" value={data.counts.answers} />
        <StatCard label="Reputation" value={data.reputation} />
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="eyebrow mb-3">Profile</h2>
          <div className="rounded-lg border border-line bg-surface p-5">
            <ProfileForm key={u.updated_at} user={u} onSaved={refresh} />
          </div>
        </section>

        <div className="space-y-10">
          <section>
            <h2 className="eyebrow mb-3">Enrolled courses ({data.enrolled.length})</h2>
            <CourseList
              items={data.enrolled}
              emptyLabel="Not enrolled in any course."
              onRemove={async (c) => {
                if (await confirm({ title: `Remove ${u.email} from ${c.code}?`, confirmLabel: "Remove", danger: true })) unenroll.mutate(c.id);
              }}
            />
            <EnrollPicker userId={u.id} enrolledIds={data.enrolled.map((c) => c.id)} onDone={refresh} />
          </section>

          {(u.role !== "student" || data.teaching.length > 0) && (
            <section>
              <h2 className="eyebrow mb-3">Teaching ({data.teaching.length})</h2>
              <CourseList items={data.teaching} emptyLabel="Not teaching any course." />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
