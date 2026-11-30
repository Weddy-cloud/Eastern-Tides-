import { useAuth } from "@clerk/clerk-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { setAuthToken } from "../api/client";
import { getMe } from "../api/users";

export function useCurrentUser() {
  const { getToken, isSignedIn } = useAuth();

  useEffect(() => {
    if (isSignedIn) {
      setAuthToken(getToken);
    }
  }, [isSignedIn, getToken]);

  return useQuery({
    queryKey: ["currentUser"],
    queryFn: getMe,
    enabled: !!isSignedIn,
  });
}
