import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CMS_HOME, STAFF_HOME } from "../../hooks/useCurrentUser";
import { COMMAND_EVENTS, MOD_KEY } from "../../lib/commands";
import { isTypingTarget } from "../../lib/focus";
import type { ShellVariant } from "../layout/AppShell";
import { Dialog } from "../ui/Dialog";

// Loaded the first time someone opens it; most page views never do.
const CommandPalette = lazy(() => import("./CommandPalette"));

/** "g" then a letter, like Gmail and GitHub. */
function goToTargets(variant: ShellVariant): Record<string, string> {
  return {
    student: { h: "/dashboard", c: "/courses", q: "/community", p: "/profile" },
    lecturer: { h: STAFF_HOME, c: "/lecturer/courses", q: "/lecturer/community", p: "/profile" },
    admin: { h: CMS_HOME, c: "/cms/courses", q: "/cms/community", p: "/profile" },
  }[variant];
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex items-center gap-1">
      {keys.map((k, i) => (
        <kbd
          key={i}
          className="min-w-6 rounded-sm border border-line-strong bg-paper px-1.5 py-0.5 text-center font-mono text-[0.6875rem] text-ink-2"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}

function ShortcutsDialog({ open, onClose, variant }: { open: boolean; onClose: () => void; variant: ShellVariant }) {
  const homeLabel = { student: "Home", lecturer: "Portal overview", admin: "CMS overview" }[variant];
  const coursesLabel = { student: "Course catalogue", lecturer: "My courses", admin: "All courses" }[variant];
  const groups: [string, [string[], string][]][] = [
    [
      "Anywhere",
      [
        [[MOD_KEY, "K"], "Open the command palette"],
        [["/"], "Search courses, pages and actions"],
        [["?"], "Show this list"],
        [["Esc"], "Close a dialog or panel"],
      ],
    ],
    [
      "Go to",
      [
        [["g", "h"], homeLabel],
        [["g", "c"], coursesLabel],
        [["g", "q"], "Community Q&A"],
        [["g", "p"], "Profile & data"],
      ],
    ],
    [
      "Asking a question",
      [
        [["Enter"], "Send"],
        [["Shift", "Enter"], "New line"],
      ],
    ],
  ];
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="sm">
      <div className="space-y-5">
        {groups.map(([title, rows]) => (
          <section key={title}>
            <h3 className="eyebrow mb-2 font-mono">{title}</h3>
            <dl className="divide-y divide-line">
              {rows.map(([keys, label]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-2 text-sm">
                  <dt className="text-ink-2">{label}</dt>
                  <dd>
                    <Keys keys={keys} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

export default function CommandCenter({ variant }: { variant: ShellVariant }) {
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const pendingG = useRef(0);

  useEffect(() => {
    const openPalette = () => {
      setShortcutsOpen(false);
      setPaletteOpen(true);
    };
    const showShortcuts = () => setShortcutsOpen(true);
    const targets = goToTargets(variant);

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      // Single-key shortcuts only apply when no dialog is open.
      if (document.querySelector('[aria-modal="true"]')) return;

      if (pendingG.current && Date.now() - pendingG.current < 1000 && targets[e.key]) {
        e.preventDefault();
        pendingG.current = 0;
        navigate(targets[e.key]);
        return;
      }
      pendingG.current = e.key === "g" ? Date.now() : 0;
      if (e.key === "/") {
        e.preventDefault();
        openPalette();
      } else if (e.key === "?") {
        e.preventDefault();
        showShortcuts();
      }
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener(COMMAND_EVENTS.OPEN_PALETTE, openPalette);
    window.addEventListener(COMMAND_EVENTS.OPEN_SHORTCUTS, showShortcuts);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(COMMAND_EVENTS.OPEN_PALETTE, openPalette);
      window.removeEventListener(COMMAND_EVENTS.OPEN_SHORTCUTS, showShortcuts);
    };
  }, [navigate, variant]);

  return (
    <>
      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette variant={variant} onClose={() => setPaletteOpen(false)} />
        </Suspense>
      )}
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} variant={variant} />
    </>
  );
}
