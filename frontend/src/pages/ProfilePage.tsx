import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../api/client";
import { exportMyData, updateMe } from "../api/users";
import Button from "../components/ui/Button";
import { Field, Input, Select } from "../components/ui/Field";
import PageHeader from "../components/ui/PageHeader";
import { PageSpinner } from "../components/ui/Spinner";

import { useCurrentUser } from "../hooks/useCurrentUser";
import type { User } from "../types/user";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useToast } from "../hooks/useToast";

export default function ProfilePage() {
  useDocumentTitle("Profile & data");
  const { data: user, isLoading } = useCurrentUser();
  if (isLoading || !user) return <PageSpinner />;
  return <Profile user={user} />;
}

function Profile({ user }: { user: User }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    first_name: user.first_name ?? "",
    last_name: user.last_name ?? "",
    student_id: user.student_id ?? "",
    department: user.department ?? "",
    level: user.level ? String(user.level) : "",
  }));

  const save = useMutation({
    mutationFn: () =>
      updateMe({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        student_id: form.student_id.trim() || null,
        department: form.department.trim() || null,
        level: form.level ? Number(form.level) : null,
      }),
    onSuccess: (u) => {
      qc.setQueryData(["currentUser"], u);
      toast.success("Profile saved.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const exportData = useMutation({
    mutationFn: exportMyData,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `eastern-tides-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="Account" title="Profile & data" description={`Signed in as ${user.email} · ${user.role}`} />

      <form
        className="space-y-5 rounded-lg border border-line bg-surface p-6"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name">{(id) => <Input id={id} value={form.first_name} onChange={set("first_name")} maxLength={80} />}</Field>
          <Field label="Last name">{(id) => <Input id={id} value={form.last_name} onChange={set("last_name")} maxLength={80} />}</Field>
        </div>
        {user.role === "student" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Student ID" className="sm:col-span-1">
              {(id) => <Input id={id} value={form.student_id} onChange={set("student_id")} maxLength={40} />}
            </Field>
            <Field label="Department" className="sm:col-span-1">
              {(id) => <Input id={id} value={form.department} onChange={set("department")} maxLength={100} />}
            </Field>
            <Field label="Level">
              {(id) => (
                <Select id={id} value={form.level} onChange={set("level")}>
                  <option value="">—</option>
                  {[100, 200, 300, 400, 500, 600].map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>

      <section className="mt-10">
        <h2 className="text-xl">Your data</h2>
        <p className="mt-1.5 text-sm text-muted">
          Download everything Eastern Tides stores about you: your profile, questions, answers and quiz results. Deleting
          your account from the account menu permanently removes all of it.
        </p>
        <Button variant="secondary" className="mt-4" onClick={() => exportData.mutate()} loading={exportData.isPending}>
          <Download className="h-4 w-4" /> Download my data
        </Button>
      </section>
    </div>
  );
}
