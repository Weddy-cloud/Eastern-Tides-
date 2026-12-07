import { useState } from "react";
import type { CreateCoursePayload, Semester } from "../../types/course";
import Button from "../ui/Button";
import { Field, Input, Select, Textarea } from "../ui/Field";

export const EMPTY_COURSE: CreateCoursePayload = {
  code: "",
  title: "",
  description: "",
  department: "",
  level: 100,
  semester: "First",
};

export default function CourseForm({
  initial = EMPTY_COURSE,
  submitLabel,
  loading,
  onSubmit,
  onCancel,
}: {
  initial?: CreateCoursePayload;
  submitLabel: string;
  loading?: boolean;
  onSubmit: (values: CreateCoursePayload) => void;
  onCancel?: () => void;
}) {
  const [v, setV] = useState(initial);
  const set = <K extends keyof CreateCoursePayload>(k: K, value: CreateCoursePayload[K]) => setV((p) => ({ ...p, [k]: value }));
  const codeOk = /^[A-Za-z0-9 -]{2,20}$/.test(v.code.trim());
  const valid = codeOk && v.title.trim().length >= 3 && v.department.trim().length >= 2;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit({ ...v, code: v.code.trim().toUpperCase(), title: v.title.trim(), department: v.department.trim() });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <Field label="Code" error={v.code && !codeOk ? "Letters, numbers and spaces" : null}>
          {(id) => <Input id={id} value={v.code} onChange={(e) => set("code", e.target.value)} placeholder="CSC 201" className="font-mono uppercase" />}
        </Field>
        <Field label="Title">
          {(id) => <Input id={id} value={v.title} maxLength={150} onChange={(e) => set("title", e.target.value)} placeholder="Data Structures" />}
        </Field>
      </div>
      <Field label="Description" hint="What the course covers. Shown in the catalogue.">
        {(id) => <Textarea id={id} rows={3} maxLength={2000} value={v.description} onChange={(e) => set("description", e.target.value)} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Department">
          {(id) => <Input id={id} value={v.department} maxLength={100} onChange={(e) => set("department", e.target.value)} placeholder="Computer Science" />}
        </Field>
        <Field label="Level">
          {(id) => (
            <Select id={id} value={v.level} onChange={(e) => set("level", Number(e.target.value))}>
              {[100, 200, 300, 400, 500, 600, 700, 800].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Semester">
          {(id) => (
            <Select id={id} value={v.semester} onChange={(e) => set("semester", e.target.value as Semester)}>
              <option value="First">First</option>
              <option value="Second">Second</option>
              <option value="Summer">Summer</option>
            </Select>
          )}
        </Field>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={loading} disabled={!valid}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
