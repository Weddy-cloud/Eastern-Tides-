import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { getMe } from "../api/users";
import type { User } from "../types/user";

export function useCurrentUser() {
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ["currentUser"],
    queryFn: getMe,
    enabled: !!isSignedIn,
    staleTime: 60_000,
  });
}

export function isStaff(user?: User | null) {
  return user?.role === "lecturer" || user?.role === "admin";
}
