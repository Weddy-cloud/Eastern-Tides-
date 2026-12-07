import { Navigate, Outlet } from "react-router-dom";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import type { UserRole } from "../../types/user";
import { PageSpinner } from "../ui/Spinner";

export default function RoleGuard({ roles }: { roles: UserRole[] }) {
  const { data: user, isLoading } = useCurrentUser();
  if (isLoading) return <PageSpinner />;
  if (!user || !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
