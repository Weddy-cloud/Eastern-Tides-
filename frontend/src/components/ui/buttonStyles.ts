import { cn } from "../../lib/utils";

export type Variant = "primary" | "secondary" | "ghost" | "danger" | "ink";
export type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 select-none";

const variants: Record<Variant, string> = {
  primary: "bg-tide text-on-accent hover:bg-tide-hover",
  ink: "bg-ink text-paper hover:bg-ink-2",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-paper",
  ghost: "text-ink-2 hover:bg-ink/5",
  danger: "bg-bad text-on-accent hover:bg-bad/90",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[0.8125rem]",
  md: "h-9 px-4 text-sm",
  lg: "h-11 px-5 text-[0.9375rem]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}
