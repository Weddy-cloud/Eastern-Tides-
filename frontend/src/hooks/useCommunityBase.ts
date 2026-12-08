import { useLocation } from "react-router-dom";

/** Community pages live under /community, or /lecturer/community inside the lecturer portal. */
export function useCommunityBase() {
  const { pathname } = useLocation();
  return pathname.startsWith("/lecturer") ? "/lecturer/community" : "/community";
}
