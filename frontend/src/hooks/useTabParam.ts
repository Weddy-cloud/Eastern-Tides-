import { useSearchParams } from "react-router-dom";
import type { TabDef } from "../components/ui/Tabs";

/** Tab state lives in ?tab= so tabs are linkable (notifications deep-link into them). */
export function useTabParam<T extends string>(tabs: readonly TabDef<T>[], fallback: T): [T, (t: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const current = (tabs.find((t) => t.id === raw)?.id ?? fallback) as T;
  const set = (t: T) => {
    const next = new URLSearchParams(params);
    if (t === fallback) next.delete("tab");
    else next.set("tab", t);
    setParams(next, { replace: true });
  };
  return [current, set];
}
