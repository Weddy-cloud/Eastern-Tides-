import { Navigate, Outlet } from "react-router-dom";
import { useRole } from "../../hooks/useCurrentUser";
import type { UserRole } from "../../types/user";
import { PageSpinner } from "../ui/Spinner";

/**
 * Hides routes from roles that can't use them. This is a convenience, not security:
 * every API call is authorized on the server against the role stored in MongoDB.
 */
export default function RoleGuard({ roles, fallback = "/dashboard" }: { roles: UserRole[]; fallback?: string }) {
  const { role, user, settled } = useRole();
  const allowed = !!role && roles.includes(role);

  // Render straight away when the Clerk claim already allows it; /auth/me confirms or overrides.
  if (allowed) return <Outlet />;
  // Otherwise wait for the authoritative answer (the user may have just been promoted).
  if (!settled && !user) return <PageSpinner />;
  return <Navigate to={fallback} replace />;
}
