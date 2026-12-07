import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, FileText, Merge, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { cn, newId } from "../../lib/utils";
import type { ContentSection, KeyTerm, StructuredContent } from "../../types/content";
import MarkdownEditor from "../community/MarkdownEditor";
import { useOpenSource } from "../sources/SourceViewer";
import Button, { IconButton } from "../ui/Button";
import { Field, Input, Textarea } from "../ui/Field";

export type EditableSection = ContentSection & { _key: string };
export type EditableContent = Omit<StructuredContent, "sections"> & { sections: EditableSection[] };

export function toEditable(c: StructuredContent): EditableContent {
  return { ...c, sections: c.sections.map((s) => ({ ...s, _key: newId() })) };
}

export function fromEditable(c: EditableContent): StructuredContent {
  const clean = (list: string[]) => list.map((s) => s.trim()).filter(Boolean);
  return {
    summary: c.summary.trim(),
    learning_objectives: clean(c.learning_objectives),
    sections: c.sections.map((s) => ({
      page_start: s.page_start,
      page_end: s.page_end,
      title: s.title.trim(),
      summary: s.summary.trim(),
      content: s.content.trim(),
      key_points: clean(s.key_points),
      key_terms: s.key_terms.filter((t) => t.term.trim() && t.definition.trim()),
    })),
  };
}

/** Problems that would make the API reject the content, shown before approving. */
export function contentProblems(c: EditableContent): string[] {
  const problems: string[] = [];
  if (!c.sections.length) problems.push("Add at least one section.");
  c.sections.forEach((s, i) => {
    if (!s.title.trim()) problems.push(`Section ${i + 1} needs a title.`);
    if (!s.content.trim()) problems.push(`"${s.title || `Section ${i + 1}`}" has no content.`);
  });
  return problems;
}

function StringListEditor({
  label,
  items,
  onChange,
  placeholder,
  max,
}: {
  label: string;
  items: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  max: number;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[0.8125rem] font-medium text-ink-2">{label}</p>
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <Input
            value={item}
            aria-label={`${label} ${i + 1}`}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            placeholder={placeholder}
          />
          <IconButton label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      ))}
      {items.length < max && (
        <button type="button" onClick={() => onChange([...items, ""])} className="inline-flex items-center gap-1 text-xs text-tide hover:underline">
          <Plus className="h-3 w-3" /> Add
        </button>
      )}
    </div>
  );
}

function KeyTermsEditor({ terms, onChange }: { terms: KeyTerm[]; onChange: (t: KeyTerm[]) => void }) {
  const set = (i: number, patch: Partial<KeyTerm>) => onChange(terms.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <div className="space-y-1.5">
      <p className="text-[0.8125rem] font-medium text-ink-2">Key terms</p>
      {terms.map((t, i) => (
        <div key={i} className="grid grid-cols-[10rem_minmax(0,1fr)_auto] items-start gap-1.5">
          <Input value={t.term} aria-label="Term" placeholder="Term" onChange={(e) => set(i, { term: e.target.value })} />
          <Textarea
            value={t.definition}
            aria-label="Definition"
            placeholder="Definition"
            rows={1}
            onChange={(e) => set(i, { definition: e.target.value })}
          />
          <IconButton label="Remove term" onClick={() => onChange(terms.filter((_, j) => j !== i))}>
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      ))}
      {terms.length < 20 && (
        <button
          type="button"
          onClick={() => onChange([...terms, { term: "", definition: "" }])}
          className="inline-flex items-center gap-1 text-xs text-tide hover:underline"
        >
          <Plus className="h-3 w-3" /> Add term
        </button>
      )}
    </div>
  );
}

function SectionCard({
  section,
  index,
  total,
  open,
  onToggle,
  onChange,
  onMove,
  onMerge,
  onDelete,
  onAddAfter,
  fileUrl,
  fileTitle,
}: {
  section: EditableSection;
  index: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<ContentSection>) => void;
  onMove: (dir: -1 | 1) => void;
  onMerge: () => void;
  onDelete: () => void;
  onAddAfter: () => void;
  fileUrl?: string;
  fileTitle?: string;
}) {
  const openSource = useOpenSource();
  const pages =
    section.page_start && section.page_end && section.page_end !== section.page_start
      ? `pp. ${section.page_start}–${section.page_end}`
      : section.page_start
        ? `p. ${section.page_start}`
        : "";
  const empty = !section.title.trim() || !section.content.trim();

  return (
    <li id={`section-${section._key}`} className={cn("scroll-mt-24 rounded-lg border bg-surface", empty ? "border-bad/50" : "border-line")}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open}>
          {open ? <ChevronDown className="h-4 w-4 shrink-0 text-muted" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted" />}
          <span className="font-mono text-[0.6875rem] text-muted">{String(index + 1).padStart(2, "0")}</span>
          <span className={cn("truncate text-sm font-medium", !section.title.trim() && "text-bad")}>{section.title || "Untitled section"}</span>
          {pages && <span className="shrink-0 font-mono text-[0.6875rem] text-muted">{pages}</span>}
        </button>
        <div className="flex shrink-0">
          {fileUrl && section.page_start && (
            <IconButton label="View source pages" onClick={() => openSource({ url: fileUrl, page: section.page_start, title: fileTitle ?? "" })}>
              <FileText className="h-3.5 w-3.5" />
            </IconButton>
          )}
          <IconButton label="Move up" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="Move down" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ArrowDown className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="Merge into previous section" disabled={index === 0} onClick={onMerge}>
            <Merge className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="Delete section" onClick={onDelete} className="hover:text-bad">
            <Trash2 className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>
      {open && (
        <div className="space-y-4 border-t border-line px-4 py-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_5rem_5rem]">
            <Field label="Section title">{(id) => <Input id={id} value={section.title} maxLength={200} onChange={(e) => onChange({ title: e.target.value })} />}</Field>
            <Field label="From page">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  value={section.page_start ?? ""}
                  onChange={(e) => onChange({ page_start: e.target.value ? Number(e.target.value) : null })}
                />
              )}
            </Field>
            <Field label="To page">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  value={section.page_end ?? ""}
                  onChange={(e) => onChange({ page_end: e.target.value ? Number(e.target.value) : null })}
                />
              )}
            </Field>
          </div>
          <Field label="Summary" hint="One or two sentences shown in the course outline.">
            {(id) => <Textarea id={id} rows={2} maxLength={1500} value={section.summary} onChange={(e) => onChange({ summary: e.target.value })} />}
          </Field>
          <div className="space-y-1.5">
            <p className="text-[0.8125rem] font-medium text-ink-2">Content</p>
            <MarkdownEditor label="Section content" value={section.content} onChange={(content) => onChange({ content })} rows={14} maxLength={40_000} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <StringListEditor label="Key points" items={section.key_points} onChange={(key_points) => onChange({ key_points })} placeholder="A takeaway students should remember" max={12} />
            <KeyTermsEditor terms={section.key_terms} onChange={(key_terms) => onChange({ key_terms })} />
          </div>
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={onAddAfter}>
              <Plus className="h-3.5 w-3.5" /> Add section below
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

const blankSection = (page: number | null): EditableSection => ({
  _key: newId(),
  title: "",
  summary: "",
  content: "",
  key_points: [],
  key_terms: [],
  page_start: page,
  page_end: page,
});

/** Edit structured course content: overview, learning objectives and ordered sections. */
export default function ContentEditor({
  value,
  onChange,
  fileUrl,
  fileTitle,
}: {
  value: EditableContent;
  onChange: (v: EditableContent) => void;
  fileUrl?: string;
  fileTitle?: string;
}) {
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => new Set(value.sections.slice(0, 1).map((s) => s._key)));
  const sections = value.sections;
  const setSections = (next: EditableSection[]) => onChange({ ...value, sections: next });
  const toggle = (key: string, force?: boolean) =>
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (force ?? !next.has(key)) next.add(key);
      else next.delete(key);
      return next;
    });

  const jump = (key: string) => {
    toggle(key, true);
    requestAnimationFrame(() => document.getElementById(`section-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const move = (i: number, dir: -1 | 1) => {
    const next = [...sections];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setSections(next);
  };

  const merge = (i: number) => {
    const prev = sections[i - 1];
    const cur = sections[i];
    const merged: EditableSection = {
      ...prev,
      content: `${prev.content.trim()}\n\n### ${cur.title}\n\n${cur.content.trim()}`.trim(),
      key_points: [...prev.key_points, ...cur.key_points.filter((p) => !prev.key_points.includes(p))].slice(0, 12),
      key_terms: [...prev.key_terms, ...cur.key_terms.filter((t) => !prev.key_terms.some((p) => p.term === t.term))].slice(0, 20),
      page_end: Math.max(prev.page_end ?? 0, cur.page_end ?? cur.page_start ?? 0) || prev.page_end,
      summary: prev.summary || cur.summary,
    };
    setSections([...sections.slice(0, i - 1), merged, ...sections.slice(i + 1)]);
    toggle(prev._key, true);
  };

  const addAfter = (i: number) => {
    const s = blankSection(sections[i]?.page_end ?? null);
    setSections([...sections.slice(0, i + 1), s, ...sections.slice(i + 1)]);
    jump(s._key);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav className="hidden lg:block" aria-label="Sections">
        <div className="sticky top-8 max-h-[calc(100vh-4rem)] overflow-y-auto">
          <p className="eyebrow mb-2">Outline</p>
          <ol className="space-y-0.5 border-l border-line">
            {sections.map((s, i) => (
              <li key={s._key}>
                <button
                  type="button"
                  onClick={() => jump(s._key)}
                  className={cn(
                    "-ml-px block w-full truncate border-l-2 py-1 pr-1 pl-3 text-left text-xs transition-colors",
                    openKeys.has(s._key) ? "border-tide text-ink" : "border-transparent text-muted hover:text-ink",
                    !s.title.trim() && "text-bad",
                  )}
                >
                  {i + 1}. {s.title || "Untitled"}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </nav>

      <div className="space-y-8">
        <section className="space-y-4 rounded-lg border border-line bg-surface p-5">
          <Field label="Overview" hint="What this material covers. Shown at the top of the lesson.">
            {(id) => <Textarea id={id} rows={4} maxLength={3000} value={value.summary} onChange={(e) => onChange({ ...value, summary: e.target.value })} />}
          </Field>
          <StringListEditor
            label="Learning objectives"
            items={value.learning_objectives}
            onChange={(learning_objectives) => onChange({ ...value, learning_objectives })}
            placeholder="e.g. Explain the difference between IaaS, PaaS and SaaS"
            max={12}
          />
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-sans text-sm font-semibold">Sections ({sections.length})</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setOpenKeys(new Set(openKeys.size ? [] : sections.map((s) => s._key)))}>
                {openKeys.size ? "Collapse all" : "Expand all"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addAfter(sections.length - 1)}>
                <Plus className="h-3.5 w-3.5" /> Add section
              </Button>
            </div>
          </div>
          <ol className="space-y-2">
            {sections.map((s, i) => (
              <SectionCard
                key={s._key}
                section={s}
                index={i}
                total={sections.length}
                open={openKeys.has(s._key)}
                onToggle={() => toggle(s._key)}
                onChange={(patch) => setSections(sections.map((x) => (x._key === s._key ? { ...x, ...patch } : x)))}
                onMove={(dir) => move(i, dir)}
                onMerge={() => merge(i)}
                onDelete={() => setSections(sections.filter((x) => x._key !== s._key))}
                onAddAfter={() => addAfter(i)}
                fileUrl={fileUrl}
                fileTitle={fileTitle}
              />
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
