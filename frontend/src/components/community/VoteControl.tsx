import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../api/client";
import { cn } from "../../lib/utils";
import type { Vote } from "../../types/discussion";
import { useToast } from "../../hooks/useToast";

/**
 * Up/down voting with optimistic updates. Re-mount with a `key` that includes the server's
 * score to pick up fresh values.
 */
export default function VoteControl({
  score,
  myVote,
  onVote,
  disabledReason,
  className,
}: {
  score: number;
  myVote: Vote;
  onVote: (value: Vote) => Promise<{ score: number; my_vote: Vote }>;
  /** When set, voting is disabled and this explains why (e.g. it's your own post). */
  disabledReason?: string;
  className?: string;
}) {
  const toast = useToast();
  const [state, setState] = useState({ score, myVote });
  const [busy, setBusy] = useState(false);

  const cast = async (value: 1 | -1) => {
    if (disabledReason) {
      toast.info(disabledReason);
      return;
    }
    if (busy) return;
    const previous = state;
    const next: Vote = state.myVote === value ? 0 : value;
    setState({ score: state.score - state.myVote + next, myVote: next });
    setBusy(true);
    try {
      const res = await onVote(next);
      setState({ score: res.score, myVote: res.my_vote });
    } catch (e) {
      setState(previous);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const arrow = (value: 1 | -1) => {
    const active = state.myVote === value;
    const Icon = value === 1 ? ChevronUp : ChevronDown;
    return (
      <button
        type="button"
        onClick={() => cast(value)}
        aria-label={value === 1 ? "Upvote: this is useful and clear" : "Downvote: this is unclear or not useful"}
        aria-pressed={active}
        title={disabledReason ?? (value === 1 ? "This is useful" : "This isn't useful")}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors",
          active
            ? value === 1
              ? "border-tide bg-tide text-on-accent"
              : "border-sun bg-sun text-on-accent"
            : "border-line-strong text-muted hover:border-ink/40 hover:text-ink",
          disabledReason && "cursor-not-allowed opacity-60",
        )}
      >
        <Icon className="h-4.5 w-4.5" strokeWidth={2.25} />
      </button>
    );
  };

  return (
    <div className={cn("flex flex-col items-center gap-1", className)}>
      {arrow(1)}
      <span
        className={cn(
          "font-mono text-base font-medium tabular-nums",
          state.score > 0 ? "text-tide" : state.score < 0 ? "text-sun" : "text-ink-2",
        )}
        aria-label={`Score ${state.score}`}
      >
        {state.score}
      </span>
      {arrow(-1)}
    </div>
  );
}
