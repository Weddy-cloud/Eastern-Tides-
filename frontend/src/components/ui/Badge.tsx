import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

type Tone = "neutral" | "tide" | "sun" | "ok" | "warn" | "bad";

const tones: Record<Tone, string> = {
  neutral: "bg-ink/[0.06] text-ink-2",
  tide: "bg-tide-soft text-tide-ink",
  sun: "bg-sun-soft text-[#8a4b0f]",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};

export default function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[0.6875rem] font-medium leading-none tracking-wide",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function CourseCode({ code, className }: { code: string; className?: string }) {
  return <span className={cn("font-mono text-xs font-medium tracking-wide text-tide", className)}>{code}</span>;
}
