import { Link } from "react-router-dom";
import { cn } from "../../lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-7 w-7", className)} aria-hidden>
      <rect width="32" height="32" rx="6" fill="#0e4d4a" />
      <path d="M5 19c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3" fill="none" stroke="#f7f5ef" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M5 24c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3" fill="none" stroke="#c9731f" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="21" cy="10" r="3" fill="#f7f5ef" />
    </svg>
  );
}

export default function Logo({ to = "/", className }: { to?: string; className?: string }) {
  return (
    <Link to={to} className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-serif text-[1.25rem] leading-none font-medium tracking-tight text-ink">Eastern Tides</span>
    </Link>
  );
}
