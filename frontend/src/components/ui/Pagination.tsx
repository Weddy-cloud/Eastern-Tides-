import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./Button";

export default function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Pagination">
      <IconButton label="Previous page" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronLeft className="h-4 w-4" />
      </IconButton>
      <span className="font-mono text-xs text-muted">
        {page} / {totalPages}
      </span>
      <IconButton label="Next page" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
        <ChevronRight className="h-4 w-4" />
      </IconButton>
    </nav>
  );
}
