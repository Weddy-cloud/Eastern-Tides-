import { useSearchParams } from "react-router-dom";

/**
 * A string filter stored in the query string, so filtered views are linkable (the CMS overview links
 * straight to "failed materials", for example). Changing any filter other than `page` resets `page`.
 */
export function useQueryParam(name: string, fallback = ""): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams();
  const value = params.get(name) ?? fallback;
  const set = (v: string) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (!v || v === fallback) next.delete(name);
        else next.set(name, v);
        if (name !== "page") next.delete("page");
        return next;
      },
      { replace: true },
    );
  };
  return [value, set];
}

/** The current `?page=` as a number (1-based). */
export function usePageParam(): [number, (p: number) => void] {
  const [raw, set] = useQueryParam("page", "1");
  const page = Math.max(1, Number.parseInt(raw, 10) || 1);
  return [page, (p) => set(String(p))];
}
