import type { DiscussionAuthor } from "../types/discussion";

export function isStaffAuthor(a: DiscussionAuthor) {
  return !a.anonymous && (a.role === "lecturer" || a.role === "admin");
}

/** Lower-case, hyphenated, at most 24 characters; matches the API's tag rules. */
export function normalizeTag(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9+#.-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 24);
}
