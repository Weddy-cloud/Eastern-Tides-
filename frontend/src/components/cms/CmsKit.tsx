import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";

/** Small building blocks shared by the /cms pages. */

export function SearchBox({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-sm focus:border-tide focus:outline-none"
      />
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center [&>*:first-child]:sm:flex-1">{children}</div>;
}

/** A bordered, horizontally scrollable table with a muted header row. */
export function DataTable({
  columns,
  children,
  empty,
  minWidth = "44rem",
}: {
  columns: (string | { label: string; className?: string })[];
  children: ReactNode;
  empty?: boolean;
  minWidth?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-line">
            {columns.map((c, i) => {
              const col = typeof c === "string" ? { label: c } : c;
              return (
                <th key={i} className={cn("px-4 py-2.5 font-medium", col.className)}>
                  {col.label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-line/60 [&>tr:last-child]:border-0 [&_td]:px-4 [&_td]:py-2.5">
          {children}
          {empty && (
            <tr>
              <td colSpan={columns.length} className="py-10 text-center text-sm text-muted">
                Nothing matches.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  to,
  alert,
}: {
  label: string;
  value: number | undefined;
  hint?: ReactNode;
  to?: string;
  alert?: boolean;
}) {
  const body = (
    <>
      <p className="eyebrow">{label}</p>
      <p className={cn("mt-1.5 font-serif text-3xl leading-none", alert && "text-bad")}>{value?.toLocaleString() ?? "—"}</p>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </>
  );
  const cls = "block rounded-lg border border-line bg-surface p-5";
  return to ? (
    <Link to={to} className={cn(cls, "transition-colors hover:border-line-strong")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Pill-style single-select filter, for a handful of options. */
export function FilterPills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            "h-8 rounded-md border px-2.5 text-xs transition-colors",
            o.id === value ? "border-tide bg-tide-soft font-medium text-tide-ink" : "border-line text-ink-2 hover:border-line-strong",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
