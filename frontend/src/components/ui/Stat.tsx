import type { ReactNode } from "react";

export default function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="border-l border-line pl-4 first:border-0 first:pl-0">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 font-serif text-3xl leading-none">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
