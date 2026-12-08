import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export interface TabDef<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export default function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: readonly TabDef<T>[];
  value: T;
  onChange: (t: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("scrollbar-none -mx-4 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0", className)}>
      <div role="tablist" className="flex gap-5">
        {tabs.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.id)}
              className={cn(
                "relative flex items-center gap-1.5 whitespace-nowrap pb-2.5 pt-1 text-sm transition-colors",
                active ? "font-medium text-ink" : "text-muted hover:text-ink",
              )}
            >
              {t.icon}
              {t.label}
              {t.count !== undefined && t.count > 0 && (
                <span
                  className={cn(
                    "rounded-sm px-1 font-mono text-[0.6875rem]",
                    active ? "bg-sun-soft text-sun-ink" : "bg-ink/[0.06] text-muted",
                  )}
                >
                  {t.count}
                </span>
              )}
              {active && <span className="absolute inset-x-0 -bottom-px h-[2px] bg-tide" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
