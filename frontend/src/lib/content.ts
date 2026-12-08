import type { StructuredContent, ContentSection } from "../types/content";
import { newId } from "./utils";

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
