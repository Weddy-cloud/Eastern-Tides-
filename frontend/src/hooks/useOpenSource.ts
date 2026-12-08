import { createContext, useContext } from "react";

export interface SourceRef {
  url: string;
  title: string;
  page?: number | null;
  snippet?: string;
}

export const SourceContext = createContext<(s: SourceRef) => void>(() => {});

/** Opens a cited PDF at a page in the side panel (see SourceViewerProvider). */
export function useOpenSource() {
  return useContext(SourceContext);
}
