import { ButtonLink } from "../components/ui/Button";
import { cn } from "../lib/utils";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export default function NotFoundPage({ embedded = false }: { embedded?: boolean }) {
  useDocumentTitle("Page not found");
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 text-center", embedded ? "py-24" : "min-h-screen")}>
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-4xl">This page drifted away.</h1>
      <p className="mt-3 max-w-sm text-sm text-muted">The link may be old, or the course may have been removed.</p>
      <ButtonLink to="/dashboard" className="mt-6">
        Back to home
      </ButtonLink>
    </div>
  );
}
