import { UserButton } from "@clerk/react";
import {
  ArrowLeftRight,
  Bot,
  BookOpen,
  FileStack,
  GraduationCap,
  History,
  Home,
  LayoutDashboard,
  Library,
  Megaphone,
  Menu,
  MessagesSquare,
  Newspaper,
  Presentation,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { CMS_HOME, STAFF_HOME, isStaff, useCurrentUser } from "../../hooks/useCurrentUser";
import { MOD_KEY, openCommandPalette } from "../../lib/commands";
import { cn } from "../../lib/utils";
import CommandCenter from "../command/CommandCenter";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

export type ShellVariant = "student" | "lecturer" | "admin";

function NavItem({ to, icon, children, end }: { to: string; icon: ReactNode; children: ReactNode; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
          isActive ? "bg-ink/[0.06] font-medium text-ink" : "text-ink-2 hover:bg-ink/[0.04] hover:text-ink",
        )
      }
    >
      <span className="text-muted [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      {children}
    </NavLink>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="eyebrow mt-6 mb-1.5 px-2.5">{children}</p>;
}

function StudentNav({ staff, admin }: { staff: boolean; admin: boolean }) {
  return (
    <>
      <SectionLabel>Study</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to="/dashboard" icon={<Home />}>
          Home
        </NavItem>
        <NavItem to="/courses" icon={<BookOpen />}>
          Course catalogue
        </NavItem>
        <NavItem to="/community" icon={<MessagesSquare />}>
          Community Q&A
        </NavItem>
      </div>
      {(staff || admin) && (
        <>
          <SectionLabel>Workspaces</SectionLabel>
          <div className="space-y-0.5">
            {staff && (
              <NavItem to={STAFF_HOME} icon={<ArrowLeftRight />}>
                Lecturer portal
              </NavItem>
            )}
            {admin && (
              <NavItem to={CMS_HOME} icon={<ShieldCheck />}>
                Admin CMS
              </NavItem>
            )}
          </div>
        </>
      )}
    </>
  );
}

function LecturerNav({ admin }: { admin: boolean }) {
  return (
    <>
      <SectionLabel>Teaching</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to="/lecturer" icon={<LayoutDashboard />} end>
          Overview
        </NavItem>
        <NavItem to="/lecturer/courses" icon={<Presentation />}>
          My courses
        </NavItem>
        <NavItem to="/lecturer/community" icon={<MessagesSquare />}>
          Community Q&A
        </NavItem>
      </div>
      <SectionLabel>Workspaces</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to="/dashboard" icon={<ArrowLeftRight />}>
          Student view
        </NavItem>
        <NavItem to="/courses" icon={<Library />}>
          Course catalogue
        </NavItem>
        {admin && (
          <NavItem to={CMS_HOME} icon={<ShieldCheck />}>
            Admin CMS
          </NavItem>
        )}
      </div>
    </>
  );
}

function CmsNav() {
  return (
    <>
      <SectionLabel>Manage</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to={CMS_HOME} icon={<LayoutDashboard />} end>
          Overview
        </NavItem>
        <NavItem to="/cms/users" icon={<Users />}>
          People
        </NavItem>
        <NavItem to="/cms/courses" icon={<Presentation />}>
          Courses
        </NavItem>
        <NavItem to="/cms/materials" icon={<FileStack />}>
          Materials
        </NavItem>
        <NavItem to="/cms/publishing" icon={<Newspaper />}>
          FAQs & announcements
        </NavItem>
      </div>
      <SectionLabel>Moderate</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to="/cms/conversations" icon={<Bot />}>
          AI conversations
        </NavItem>
        <NavItem to="/cms/community" icon={<MessagesSquare />}>
          Community Q&A
        </NavItem>
      </div>
      <SectionLabel>Platform</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to="/cms/broadcast" icon={<Megaphone />}>
          Broadcast
        </NavItem>
        <NavItem to="/cms/audit" icon={<History />}>
          Audit log
        </NavItem>
      </div>
      <SectionLabel>Workspaces</SectionLabel>
      <div className="space-y-0.5">
        <NavItem to={STAFF_HOME} icon={<ArrowLeftRight />}>
          Lecturer portal
        </NavItem>
        <NavItem to="/dashboard" icon={<Library />}>
          Student view
        </NavItem>
      </div>
    </>
  );
}

function SearchButton() {
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      className="mx-3 mt-1 flex h-8 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-left text-[0.8125rem] text-muted transition-colors hover:border-line-strong hover:text-ink"
    >
      <Search className="h-3.5 w-3.5" aria-hidden />
      <span className="flex-1">Search…</span>
      <kbd className="font-mono text-[0.625rem] tracking-wide">{MOD_KEY} K</kbd>
    </button>
  );
}

function SidebarContent({ variant }: { variant: ShellVariant }) {
  const { data: user } = useCurrentUser();
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const admin = user?.role === "admin";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SearchButton />
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pt-2">
        {variant === "admin" ? (
          <CmsNav />
        ) : variant === "lecturer" ? (
          <LecturerNav admin={admin} />
        ) : (
          <StudentNav staff={isStaff(user)} admin={admin} />
        )}

        <SectionLabel>You</SectionLabel>
        <div className="space-y-0.5">
          <NavItem to="/profile" icon={<UserRound />}>
            Profile & data
          </NavItem>
        </div>
      </nav>

      <div className="flex items-center gap-3 border-t border-line px-4 py-3">
        <UserButton />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name || user?.email || "…"}</p>
          <p className="flex items-center gap-1 text-xs text-muted capitalize">
            {user?.role === "student" && <GraduationCap className="h-3 w-3" />}
            {user?.role ?? ""}
          </p>
        </div>
        <ThemeToggle />
      </div>
    </div>
  );
}

function PortalTag({ variant }: { variant: ShellVariant }) {
  if (variant === "student") return null;
  return (
    <span
      className={cn(
        "rounded-sm px-1.5 py-0.5 font-mono text-[0.625rem] font-medium tracking-wider text-on-accent uppercase",
        variant === "admin" ? "bg-sun" : "bg-tide",
      )}
    >
      {variant === "admin" ? "Admin CMS" : "Lecturer"}
    </span>
  );
}

export default function AppShell({ variant = "student" }: { variant?: ShellVariant }) {
  const location = useLocation();
  // The drawer is open only for the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const mobileOpen = openOn === location.pathname;
  const setMobileOpen = (open: boolean) => setOpenOn(open ? location.pathname : null);
  const home = { student: "/dashboard", lecturer: STAFF_HOME, admin: CMS_HOME }[variant];
  const sidebarTone = {
    student: "bg-sidebar",
    lecturer: "bg-tide-soft/70 border-t-2 border-t-tide",
    admin: "bg-sun-soft/50 border-t-2 border-t-sun",
  }[variant];

  // New page, new scroll position (tab and filter changes only touch the query string, so they keep it).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only z-[200] rounded-md bg-ink px-3 py-2 text-sm text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <CommandCenter variant={variant} />

      {/* Desktop sidebar */}
      <aside className={cn("fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line lg:flex", sidebarTone)}>
        <div className="flex h-14 items-center justify-between px-4">
          <Logo to={home} />
          <NotificationBell />
        </div>
        <div className="-mt-1 px-4">
          <PortalTag variant={variant} />
        </div>
        <SidebarContent variant={variant} />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-paper/95 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <Logo to={home} />
          <PortalTag variant={variant} />
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={openCommandPalette}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-ink/5"
            aria-label="Search"
          >
            <Search className="h-[1.125rem] w-[1.125rem]" />
          </button>
          <NotificationBell align="right" />
          <button
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-ink/5"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu" onKeyDown={(e) => e.key === "Escape" && setMobileOpen(false)}>
          <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setMobileOpen(false)} />
          <div className={cn("absolute inset-y-0 right-0 flex w-72 animate-slide-in flex-col", sidebarTone)}>
            <div className="flex h-14 items-center justify-end px-3">
              <button
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-ink/5"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent variant={variant} />
          </div>
        </div>
      )}

      <main id="main" tabIndex={-1} className="outline-none lg:pl-60">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 lg:py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
