import { useEffect } from "react";

const APP_NAME = "Eastern Tides";

export function formatTitle(title?: string | null): string {
  return title ? `${title} · ${APP_NAME}` : APP_NAME;
}

/** Sets the browser tab title while the calling page is mounted. Pass nothing until data loads. */
export function useDocumentTitle(title?: string | null) {
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = formatTitle(title);
    return () => {
      document.title = previous;
    };
  }, [title]);
}
