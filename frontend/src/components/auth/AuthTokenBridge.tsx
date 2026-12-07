import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { setAuthToken } from "../../api/client";

/** Registers Clerk's token getter with the API client before any child can fire a request. */
export default function AuthTokenBridge({ children }: { children: ReactNode }) {
  const { getToken, isSignedIn, userId } = useAuth();
  const queryClient = useQueryClient();
  const lastUser = useRef(userId);

  setAuthToken(() => getToken());

  useEffect(() => {
    // Never show one account's cached data to the next account on a shared machine.
    if (lastUser.current && lastUser.current !== userId) queryClient.clear();
    lastUser.current = userId;
  }, [userId, isSignedIn, queryClient]);

  return <>{children}</>;
}
