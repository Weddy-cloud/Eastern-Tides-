import { useLocation } from "react-router-dom";

/** Community pages live under /community, /lecturer/community in the lecturer portal, or /cms/community in the admin CMS. */
export function useCommunityBase() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/lecturer")) return "/lecturer/community";
  if (pathname.startsWith("/cms")) return "/cms/community";
  return "/community";
}
