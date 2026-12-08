import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, FileText, MessageSquarePlus, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getCourseOutline, getMaterialContent } from "../api/content";
import { getCourse } from "../api/courses";

import Badge, { CourseCode } from "../components/ui/Badge";
import { ButtonLink } from "../components/ui/Button";
import Markdown from "../components/ui/Markdown";
import ListenButton from "../components/voice/ListenButton";
import PageHeader from "../components/ui/PageHeader";
import { PageSpinner } from "../components/ui/Spinner";
import { cn } from "../lib/utils";
import type { SectionWithId } from "../types/content";
import { MATERIAL_TYPE_LABELS } from "../types/material";
import NotFoundPage from "./NotFoundPage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useOpenSource } from "../hooks/useOpenSource";
import { lessonUrl } from "../lib/urls";

/** What "Listen" reads for a lesson section: its heading, body, then the key points as a recap. */
function sectionScript(s: SectionWithId): string {
  const recap = s.key_points.length ? `\n\nKey points:\n${s.key_points.map((p) => `- ${p}`).join("\n")}` : "";
  return `## ${s.title}\n\n${s.content}${recap}`;
}

function pagesLabel(s: SectionWithId) {
  if (!s.page_start) return "";
  return s.page_end && s.page_end !== s.page_start ? `pp. ${s.page_start}–${s.page_end}` : `p. ${s.page_start}`;
}

/** Tracks which section is on screen, for the table of contents. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!ids.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace("section-", ""));
      },
      { rootMargin: "-10% 0px -70% 0px" },
    );
    ids.forEach((id) => {
      const el = document.getElementById(`section-${id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  return active;
}

export default function LessonReaderPage() {
  const { courseId = "", materialId = "" } = useParams();
  const { hash } = useLocation();
  const openSource = useOpenSource();
  const courseQ = useQuery({ queryKey: ["course", courseId], queryFn: () => getCourse(courseId) });
  const contentQ = useQuery({ queryKey: ["material-content", materialId], queryFn: () => getMaterialContent(materialId) });
  useDocumentTitle(contentQ.data?.title);
  const outlineQ = useQuery({ queryKey: ["course-outline", courseId], queryFn: () => getCourseOutline(courseId) });

  const m = contentQ.data;
  const active = useActiveSection(m?.sections.map((s) => s.id) ?? []);

  // Links from the outline jump to a section (#section-<id>) once the content has rendered.
  useEffect(() => {
    if (m && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  }, [m?.material_id, hash]); // eslint-disable-line react-hooks/exhaustive-deps

  if (contentQ.isLoading) return <PageSpinner />;
  if (!m) return <NotFoundPage embedded />;

  const outline = outlineQ.data ?? [];
  const idx = outline.findIndex((o) => o.material_id === m.material_id);
  const prev = idx > 0 ? outline[idx - 1] : null;
  const next = idx >= 0 && idx < outline.length - 1 ? outline[idx + 1] : null;
  const course = courseQ.data;

  return (
    <div>
      <PageHeader
        back={{ to: `/courses/${courseId}?tab=lessons`, label: course ? `${course.code} lessons` : "Lessons" }}
        eyebrow={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {course && <CourseCode code={course.code} />}
            <span>{m.week != null ? `Week ${m.week}` : "Unscheduled"}</span>
            <Badge>{MATERIAL_TYPE_LABELS[m.type]}</Badge>
          </span>
        }
        title={m.title}
        actions={
          <>
            <button
              onClick={() => openSource({ url: m.file_url, title: m.title, page: 1 })}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-[0.8125rem] hover:bg-paper"
            >
              <FileText className="h-3.5 w-3.5" /> Original PDF
            </button>
            <ButtonLink to={`/courses/${courseId}?tab=ask`} size="sm" variant="secondary">
              Ask the assistant
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <article className="min-w-0 max-w-3xl">
          {(m.summary || m.learning_objectives.length > 0) && (
            <section className="mb-10 rounded-lg border border-line bg-surface p-5">
              {m.summary && <p className="text-[0.9375rem] leading-relaxed text-ink-2">{m.summary}</p>}
              {m.learning_objectives.length > 0 && (
                <div className={cn(m.summary && "mt-4 border-t border-line pt-4")}>
                  <p className="eyebrow mb-2 flex items-center gap-1.5">
                    <Target className="h-3 w-3" /> By the end you should be able to
                  </p>
                  <ul className="space-y-1.5 text-sm text-ink-2">
                    {m.learning_objectives.map((o) => (
                      <li key={o} className="flex gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-sun" />
                        {o}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {m.sections.map((s, i) => (
            <section key={s.id} id={`section-${s.id}`} className="mb-12 scroll-mt-20">
              <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-line pb-2">
                <h2 className="text-[1.375rem] leading-snug">
                  <span className="mr-2 font-mono text-sm text-muted">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                <div className="flex shrink-0 items-center gap-3">
                  <ListenButton id={`lesson-${s.id}`} text={sectionScript(s)} />
                  {s.page_start && (
                    <button
                      onClick={() => openSource({ url: m.file_url, title: m.title, page: s.page_start })}
                      className="shrink-0 font-mono text-xs text-tide hover:underline"
                      title="Open these pages of the original PDF"
                    >
                      {pagesLabel(s)}
                    </button>
                  )}
                </div>
              </div>
              <div className="prose-lesson">
                <Markdown text={s.content} />
              </div>
              {(s.key_points.length > 0 || s.key_terms.length > 0) && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {s.key_points.length > 0 && (
                    <div className="rounded-md border-l-2 border-sun bg-sun-soft/40 px-4 py-3">
                      <p className="eyebrow mb-1.5">Key points</p>
                      <ul className="list-disc space-y-1 pl-4 text-sm text-ink-2">
                        {s.key_points.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {s.key_terms.length > 0 && (
                    <div className="rounded-md border-l-2 border-tide bg-tide-soft/40 px-4 py-3">
                      <p className="eyebrow mb-1.5">Key terms</p>
                      <dl className="space-y-1.5 text-sm">
                        {s.key_terms.map((t) => (
                          <div key={t.term}>
                            <dt className="inline font-medium text-ink">{t.term}: </dt>
                            <dd className="inline text-ink-2">{t.definition}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </div>
              )}
            </section>
          ))}

          <nav className="mt-4 grid gap-3 border-t border-line pt-6 sm:grid-cols-2" aria-label="Lessons">
            {prev ? (
              <Link to={lessonUrl(courseId, prev.material_id)} className="rounded-lg border border-line bg-surface px-4 py-3 hover:border-tide/50">
                <span className="flex items-center gap-1 text-xs text-muted">
                  <ArrowLeft className="h-3 w-3" /> Previous
                </span>
                <span className="mt-0.5 block truncate text-sm font-medium">{prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link to={lessonUrl(courseId, next.material_id)} className="rounded-lg border border-line bg-surface px-4 py-3 text-right hover:border-tide/50">
                <span className="flex items-center justify-end gap-1 text-xs text-muted">
                  Next <ArrowRight className="h-3 w-3" />
                </span>
                <span className="mt-0.5 block truncate text-sm font-medium">{next.title}</span>
              </Link>
            )}
          </nav>

          <div className="mt-8 rounded-lg border border-dashed border-line-strong px-5 py-4 text-sm text-muted">
            Still stuck on something in this lesson?{" "}
            <Link to={`/community/ask?course=${courseId}`} className="inline-flex items-center gap-1 text-tide hover:underline">
              <MessageSquarePlus className="h-3.5 w-3.5" /> Ask the community
            </Link>
          </div>
        </article>

        <nav className="hidden lg:block" aria-label="On this page">
          <div className="sticky top-8 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <p className="eyebrow mb-2">On this page</p>
            <ol className="space-y-0.5 border-l border-line">
              {m.sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#section-${s.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(`section-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                      history.replaceState(null, "", `#section-${s.id}`);
                    }}
                    className={cn(
                      "-ml-px block border-l-2 py-1 pl-3 text-xs leading-snug transition-colors",
                      active === s.id ? "border-tide font-medium text-ink" : "border-transparent text-muted hover:text-ink",
                    )}
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>
      </div>
    </div>
  );
}
