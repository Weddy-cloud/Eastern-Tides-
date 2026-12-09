import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { getMe } from "../api/users";
import type { User, UserRole } from "../types/user";

export function useCurrentUser() {
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ["currentUser"],
    queryFn: getMe,
    enabled: !!isSignedIn,
    staleTime: 60_000,
    // Roles can be changed directly in the database; pick that up when the user returns to the tab.
    refetchOnWindowFocus: true,
  });
}

export function isStaff(user?: { role?: UserRole } | null) {
  return user?.role === "lecturer" || user?.role === "admin";
}

export const STAFF_HOME = "/lecturer";
export const CMS_HOME = "/cms";

/**
 * The user's role. The API's answer (`/auth/me`, read from MongoDB) is authoritative; until it
 * arrives, the Clerk session claim (mirrored from MongoDB) lets the UI route without waiting.
 */
export function useRole(): { role: UserRole | undefined; user: User | undefined; settled: boolean } {
  const { sessionClaims } = useAuth();
  const { data: user, isLoading } = useCurrentUser();
  return { role: user?.role ?? sessionClaims?.role, user, settled: !isLoading };
}
