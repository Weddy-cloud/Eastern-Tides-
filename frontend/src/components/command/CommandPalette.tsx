import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BookOpen,
  CornerDownLeft,
  Home,
  Keyboard,
  LayoutDashboard,
  Library,
  Loader2,
  Monitor,
  Moon,
  PenLine,
  Presentation,
  Search,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { getCourses } from "../../api/courses";
import { useDebounced } from "../../hooks/useDebounced";
import { CMS_HOME, STAFF_HOME, isStaff, useCurrentUser } from "../../hooks/useCurrentUser";
import { useTheme } from "../../hooks/useTheme";
import { filterCommands, openShortcuts, uniqueById, type Command } from "../../lib/commands";
import { trapTabKey } from "../../lib/focus";
import { cn } from "../../lib/utils";
import type { Course } from "../../types/course";
import type { ShellVariant } from "../layout/AppShell";

function courseCommand(course: Course, group: string, go: (to: string) => void, manage: boolean): Command {
  return {
    id: `course:${course.id}`,
    group,
    label: `${course.code} · ${course.title}`,
    keywords: `${course.department} level ${course.level} ${course.lecturer_name ?? ""}`,
    hint: manage ? "Manage" : course.is_enrolled ? "Enrolled" : undefined,
    icon: manage ? <Presentation /> : <BookOpen />,
    perform: () => go(manage ? `/lecturer/courses/${course.id}` : `/courses/${course.id}`),
  };
}

const CMS_LINKS: readonly [label: string, to: string, keywords: string][] = [
  ["Admin CMS", CMS_HOME, "admin overview platform"],
  ["CMS: People", "/cms/users", "admin users roles suspend enroll"],
  ["CMS: Courses", "/cms/courses", "admin archive transfer owner"],
  ["CMS: Materials", "/cms/materials", "admin uploads drafts reindex failed"],
  ["CMS: FAQs & announcements", "/cms/publishing", "admin faq news"],
  ["CMS: AI conversations", "/cms/conversations", "admin chat review feedback"],
  ["CMS: Community moderation", "/cms/community", "admin discussions questions"],
  ["CMS: Broadcast", "/cms/broadcast", "admin notify message everyone"],
  ["CMS: Audit log", "/cms/audit", "admin history who changed"],
];

/** Rendered only while open, so its query and selection reset each time it opens. */
export default function CommandPalette({ variant, onClose }: { variant: ShellVariant; onClose: () => void }) {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { preference, setPreference } = useTheme();
  const staff = isStaff(user);
  const admin = user?.role === "admin";
  const inPortal = variant === "lecturer" && staff;

  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const debounced = useDebounced(query.trim(), 200);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const enrolledQ = useQuery({
    queryKey: ["courses", { enrolled: true }],
    queryFn: () => getCourses({ enrolled: true, limit: 50 }),
  });
  const teachingQ = useQuery({
    queryKey: ["courses", { mine: true, include_archived: false }],
    queryFn: () => getCourses({ mine: true }),
    enabled: staff,
  });
  const searchQ = useQuery({
    queryKey: ["courses", { search: debounced, limit: 8 }],
    queryFn: () => getCourses({ search: debounced, limit: 8 }),
    enabled: debounced.length >= 2,
    staleTime: 60_000,
  });

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => {
      onClose();
      navigate(to);
    };
    const nav: Command[] = inPortal
      ? [
          { id: "nav:overview", group: "Go to", label: "Overview", icon: <LayoutDashboard />, perform: () => go(STAFF_HOME) },
          { id: "nav:my-courses", group: "Go to", label: "My courses", icon: <Presentation />, perform: () => go("/lecturer/courses") },
          { id: "nav:community", group: "Go to", label: "Community Q&A", keywords: "discussions forum", icon: <Library />, perform: () => go("/lecturer/community") },
          { id: "nav:student", group: "Go to", label: "Student view", icon: <ArrowLeftRight />, perform: () => go("/dashboard") },
        ]
      : [
          { id: "nav:home", group: "Go to", label: "Home", keywords: "dashboard", icon: <Home />, perform: () => go("/dashboard") },
          { id: "nav:catalogue", group: "Go to", label: "Course catalogue", keywords: "browse enroll", icon: <BookOpen />, perform: () => go("/courses") },
          { id: "nav:community", group: "Go to", label: "Community Q&A", keywords: "discussions forum", icon: <Library />, perform: () => go("/community") },
          ...(staff
            ? [{ id: "nav:portal", group: "Go to", label: "Lecturer portal", icon: <ArrowLeftRight />, perform: () => go(STAFF_HOME) }]
            : []),
        ];
    nav.push({ id: "nav:profile", group: "Go to", label: "Profile & data", keywords: "account export", icon: <UserRound />, perform: () => go("/profile") });
    if (admin)
      nav.push(
        ...CMS_LINKS.map<Command>(([label, to, keywords]) => ({ id: `nav:${to}`, group: "Go to", label, keywords, icon: <ShieldCheck />, perform: () => go(to) })),
      );

    const courses = uniqueById([
      ...(inPortal ? (teachingQ.data?.items ?? []).map((c) => courseCommand(c, "Your courses", go, true)) : []),
      ...(enrolledQ.data?.items ?? []).map((c) => courseCommand(c, "Your courses", go, false)),
    ]);
    const found = (debounced.length >= 2 ? (searchQ.data?.items ?? []) : []).map((c) =>
      courseCommand(c, "Catalogue", go, inPortal && c.can_manage),
    );

    const themeLabel = { light: "light", dark: "dark", system: "your system setting" } as const;
    const actions: Command[] = [
      {
        id: "action:ask",
        group: "Actions",
        label: "Ask the community a question",
        keywords: "post new question help",
        icon: <PenLine />,
        perform: () => go(inPortal ? "/lecturer/community/ask" : "/community/ask"),
      },
      ...(["light", "dark", "system"] as const)
        .filter((p) => p !== preference)
        .map<Command>((p) => ({
          id: `theme:${p}`,
          group: "Actions",
          label: `Switch to ${themeLabel[p]} theme`,
          keywords: "appearance colour color mode dark light",
          icon: p === "dark" ? <Moon /> : p === "light" ? <Sun /> : <Monitor />,
          perform: () => {
            setPreference(p);
            onClose();
          },
        })),
      {
        id: "action:shortcuts",
        group: "Actions",
        label: "Keyboard shortcuts",
        keywords: "help keys hotkeys",
        icon: <Keyboard />,
        hint: "?",
        perform: () => {
          onClose();
          openShortcuts();
        },
      },
    ];

    // Catalogue results that are already listed under "Your courses" would be duplicates.
    const courseIds = new Set(courses.map((c) => c.id));
    return [...nav, ...courses, ...found.filter((c) => !courseIds.has(c.id)), ...actions];
  }, [inPortal, staff, admin, teachingQ.data, enrolledQ.data, searchQ.data, debounced, preference, setPreference, navigate, onClose]);

  const results = useMemo(() => filterCommands(commands, query), [commands, query]);
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));
  const optionId = (i: number) => `${listId}-opt-${i}`;

  useEffect(() => {
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
      e.preventDefault();
      setActive(results.length ? (activeIndex + 1) % results.length : 0);
    } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
      e.preventDefault();
      setActive(results.length ? (activeIndex - 1 + results.length) % results.length : 0);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(0, results.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[activeIndex]?.perform();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (panelRef.current) {
      trapTabKey(e.nativeEvent, panelRef.current);
    }
  };

  const searching = debounced.length >= 2 && searchQ.isFetching;

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-start justify-center px-3 pt-[10vh] sm:pt-[14vh]">
      <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={onKeyDown}
        className="relative flex max-h-[70vh] w-full max-w-xl animate-fade-in flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          {searching ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted" aria-hidden />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          )}
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search courses, pages and actions…"
            className="h-12 w-full bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-muted"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results.length ? optionId(activeIndex) : undefined}
            aria-autocomplete="list"
            spellCheck={false}
          />
          <kbd className="hidden rounded-sm border border-line px-1.5 py-0.5 font-mono text-[0.625rem] text-muted sm:block">
            esc
          </kbd>
        </div>

        <ul id={listId} role="listbox" aria-label="Results" className="overflow-y-auto overscroll-contain p-1.5">
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-muted">
              {searching ? "Searching the catalogue…" : `No matches for “${query.trim()}”.`}
            </li>
          )}
          {results.map((cmd, i) => {
            const header = i === 0 || results[i - 1].group !== cmd.group ? cmd.group : null;
            return (
              <li key={cmd.id} role="presentation">
                {header && (
                  <p className="eyebrow px-2.5 pt-2.5 pb-1" role="presentation">
                    {header}
                  </p>
                )}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === activeIndex}
                  onMouseMove={() => i !== activeIndex && setActive(i)}
                  onClick={() => cmd.perform()}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm",
                    i === activeIndex ? "bg-tide-soft text-ink" : "text-ink-2",
                  )}
                >
                  <span className={cn("shrink-0 [&>svg]:h-4 [&>svg]:w-4", i === activeIndex ? "text-tide" : "text-muted")}>
                    {cmd.icon}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                  {cmd.hint && <span className="shrink-0 font-mono text-[0.6875rem] text-muted">{cmd.hint}</span>}
                  {i === activeIndex && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 border-t border-line px-4 py-2 text-[0.6875rem] text-muted sm:flex">
          <span>
            <kbd className="font-mono">↑↓</kbd> navigate
          </span>
          <span>
            <kbd className="font-mono">↵</kbd> open
          </span>
          <span className="ml-auto">Type 2+ letters to search the whole catalogue</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
