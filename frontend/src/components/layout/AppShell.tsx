import { UserButton } from "@clerk/react";
import { BookOpen, GraduationCap, Home, Menu, Presentation, ShieldCheck, UserRound, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { isStaff, useCurrentUser } from "../../hooks/useCurrentUser";
import { cn } from "../../lib/utils";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";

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

function SidebarContent() {
  const { data: user } = useCurrentUser();
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ");

  return (
    <div className="flex h-full flex-col">
      <nav className="flex-1 overflow-y-auto px-3 pt-2">
        <SectionLabel>Study</SectionLabel>
        <div className="space-y-0.5">
          <NavItem to="/dashboard" icon={<Home />}>
            Home
          </NavItem>
          <NavItem to="/courses" icon={<BookOpen />}>
            Course catalogue
          </NavItem>
        </div>

        {isStaff(user) && (
          <>
            <SectionLabel>Teaching</SectionLabel>
            <div className="space-y-0.5">
              <NavItem to="/teach" icon={<Presentation />}>
                My courses
              </NavItem>
            </div>
          </>
        )}

        {user?.role === "admin" && (
          <>
            <SectionLabel>Administration</SectionLabel>
            <div className="space-y-0.5">
              <NavItem to="/admin" icon={<ShieldCheck />}>
                Platform
              </NavItem>
            </div>
          </>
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
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{name || user?.email || "…"}</p>
          <p className="flex items-center gap-1 text-xs text-muted capitalize">
            {user?.role === "student" && <GraduationCap className="h-3 w-3" />}
            {user?.role ?? ""}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const location = useLocation();
  // The drawer is open only for the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const mobileOpen = openOn === location.pathname;
  const setMobileOpen = (open: boolean) => setOpenOn(open ? location.pathname : null);

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-[#f2efe7] lg:flex">
        <div className="flex h-14 items-center justify-between px-4">
          <Logo to="/dashboard" />
          <NotificationBell />
        </div>
        <SidebarContent />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-paper/95 px-4 backdrop-blur lg:hidden">
        <Logo to="/dashboard" />
        <div className="flex items-center gap-1">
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
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 right-0 flex w-72 animate-slide-in flex-col bg-[#f2efe7]">
            <div className="flex h-14 items-center justify-end px-3">
              <button
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-ink/5"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent />
          </div>
        </div>
      )}

      <main className="lg:pl-60">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 lg:py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
