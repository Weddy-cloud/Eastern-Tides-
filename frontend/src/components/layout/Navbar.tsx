import { UserButton, useAuth } from "@clerk/clerk-react";
import { BookOpen, GraduationCap, LayoutDashboard, Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { cn } from "../../lib/utils";

export default function Navbar() {
  const { isSignedIn } = useAuth();
  const { data: user } = useCurrentUser();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) => location.pathname.startsWith(path);

  const navLinks = (
    <>
      <Link
        to="/dashboard"
        onClick={() => setMobileOpen(false)}
        className={cn(
          "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          isActive("/dashboard")
            ? "bg-primary/10 text-primary"
            : "text-gray-600 hover:bg-gray-100"
        )}
      >
        <LayoutDashboard className="h-4 w-4" />
        Dashboard
      </Link>
      <Link
        to="/courses"
        onClick={() => setMobileOpen(false)}
        className={cn(
          "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          isActive("/courses")
            ? "bg-primary/10 text-primary"
            : "text-gray-600 hover:bg-gray-100"
        )}
      >
        <BookOpen className="h-4 w-4" />
        Courses
      </Link>
      {user && (user.role === "lecturer" || user.role === "admin") && (
        <Link
          to="/admin"
          onClick={() => setMobileOpen(false)}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            isActive("/admin")
              ? "bg-primary/10 text-primary"
              : "text-gray-600 hover:bg-gray-100"
          )}
        >
          Admin
        </Link>
      )}
    </>
  );

  return (
    <nav className="border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 text-xl font-bold text-primary">
              <GraduationCap className="h-7 w-7" />
              Eastern Tides
            </Link>

            {isSignedIn && (
              <div className="hidden items-center gap-1 md:flex">
                {navLinks}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <>
                <UserButton afterSignOutUrl="/" />
                <button
                  onClick={() => setMobileOpen(!mobileOpen)}
                  className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 md:hidden"
                  aria-label="Toggle menu"
                >
                  {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <Link
                  to="/sign-in"
                  className="text-sm font-medium text-gray-600 hover:text-gray-900"
                >
                  Sign In
                </Link>
                <Link
                  to="/sign-up"
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {isSignedIn && mobileOpen && (
        <div className="border-t border-gray-100 bg-white px-4 pb-4 pt-2 md:hidden">
          <div className="flex flex-col gap-1">
            {navLinks}
          </div>
        </div>
      )}
    </nav>
  );
}
