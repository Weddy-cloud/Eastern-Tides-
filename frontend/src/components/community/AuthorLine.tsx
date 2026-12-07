import { GraduationCap, UserRound } from "lucide-react";
import { cn, timeAgo } from "../../lib/utils";
import type { DiscussionAuthor } from "../../types/discussion";
import Badge from "../ui/Badge";

function initialsOf(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function isStaffAuthor(a: DiscussionAuthor) {
  return !a.anonymous && (a.role === "lecturer" || a.role === "admin");
}

export default function AuthorLine({
  author,
  verb,
  at,
  edited,
  mine,
  className,
}: {
  author: DiscussionAuthor;
  verb: string;
  at: string;
  edited?: string | null;
  mine?: boolean;
  className?: string;
}) {
  const staff = isStaffAuthor(author);
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[0.6875rem] font-medium",
          author.anonymous ? "bg-ink/[0.06] text-muted" : staff ? "bg-tide text-white" : "bg-sun-soft text-[#8a4b0f]",
        )}
        aria-hidden
      >
        {author.anonymous ? <UserRound className="h-4 w-4" /> : initialsOf(author.name)}
      </span>
      <div className="min-w-0 text-xs leading-snug">
        <p className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-ink">{author.name}</span>
          {mine && <span className="text-muted">(you)</span>}
          {staff && (
            <Badge tone="tide">
              <GraduationCap className="h-3 w-3" /> {author.role === "admin" ? "Staff" : "Lecturer"}
            </Badge>
          )}
          {!author.anonymous && (
            <span className="font-mono text-[0.6875rem] text-muted" title="Reputation earned from votes and accepted answers">
              {author.reputation.toLocaleString()} rep
            </span>
          )}
        </p>
        <p className="text-muted">
          {verb} {timeAgo(at)}
          {edited && <span title={new Date(edited).toLocaleString()}> · edited {timeAgo(edited)}</span>}
        </p>
      </div>
    </div>
  );
}
