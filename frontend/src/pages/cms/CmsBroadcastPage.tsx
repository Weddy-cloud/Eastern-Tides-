import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getAdminCourses, sendBroadcast } from "../../api/admin";
import { errorMessage } from "../../api/client";
import Button from "../../components/ui/Button";
import { Field, Input, Select, Textarea } from "../../components/ui/Field";
import PageHeader from "../../components/ui/PageHeader";
import { useConfirm } from "../../hooks/useConfirm";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useToast } from "../../hooks/useToast";
import type { BroadcastAudience } from "../../types/admin";

const AUDIENCES: { id: BroadcastAudience; label: string }[] = [
  { id: "everyone", label: "Everyone" },
  { id: "students", label: "All students" },
  { id: "lecturers", label: "All lecturers" },
  { id: "staff", label: "Lecturers and admins" },
  { id: "course", label: "Students in one course" },
];

export default function CmsBroadcastPage() {
  useDocumentTitle("Broadcast · Admin CMS");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [audience, setAudience] = useState<BroadcastAudience>("everyone");
  const [courseId, setCourseId] = useState("");
  const toast = useToast();
  const confirm = useConfirm();

  const courses = useQuery({
    queryKey: ["admin-courses", { state: "active", all: true }],
    queryFn: () => getAdminCourses({ state: "active", limit: 100 }),
    enabled: audience === "course",
  });

  const send = useMutation({
    mutationFn: () =>
      sendBroadcast({ title: title.trim(), body: body.trim(), link: link.trim(), audience, course_id: audience === "course" ? courseId : undefined }),
    onSuccess: ({ sent }) => {
      toast.success(`Sent to ${sent.toLocaleString()} ${sent === 1 ? "person" : "people"}.`);
      setTitle("");
      setBody("");
      setLink("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const linkOk = !link.trim() || /^\/\S*$/.test(link.trim());
  const valid = title.trim().length >= 3 && linkOk && (audience !== "course" || !!courseId);
  const audienceLabel = AUDIENCES.find((a) => a.id === audience)?.label.toLowerCase();

  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="Admin CMS" title="Broadcast" description="Send an in-app notification. It appears in the bell for every recipient. Suspended accounts are skipped." />
      <form
        className="space-y-5 rounded-lg border border-line bg-surface p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (valid && (await confirm({ title: `Send to ${audienceLabel}?`, body: title.trim(), confirmLabel: "Send" }))) send.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Audience">
            {(id) => (
              <Select id={id} value={audience} onChange={(e) => setAudience(e.target.value as BroadcastAudience)}>
                {AUDIENCES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {audience === "course" && (
            <Field label="Course">
              {(id) => (
                <Select id={id} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  <option value="">Choose a course…</option>
                  {courses.data?.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.title} ({c.student_count})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
        <Field label="Title">{(id) => <Input id={id} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Scheduled maintenance on Saturday" />}</Field>
        <Field label="Message" hint={`${body.length}/500`}>
          {(id) => <Textarea id={id} rows={4} value={body} maxLength={500} onChange={(e) => setBody(e.target.value)} />}
        </Field>
        <Field label="Link (optional)" hint="A page inside the app, such as /courses or /community." error={linkOk ? null : "Use a path that starts with /"}>
          {(id) => <Input id={id} value={link} maxLength={300} onChange={(e) => setLink(e.target.value)} placeholder="/courses" className="font-mono" />}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" disabled={!valid} loading={send.isPending}>
            Send notification
          </Button>
        </div>
      </form>
    </div>
  );
}
