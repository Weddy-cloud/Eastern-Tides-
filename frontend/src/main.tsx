import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ApiError } from "./api/client";
import App from "./App";
import AuthTokenBridge from "./components/auth/AuthTokenBridge";
import ThemedClerkProvider from "./components/auth/ThemedClerkProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import { SourceViewerProvider } from "./components/sources/SourceViewer";
import { ConfirmProvider } from "./components/ui/Dialog";
import { ToastProvider } from "./components/ui/Toast";
import "./index.css";

const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

if (!CLERK_PUBLISHABLE_KEY) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY environment variable");
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => {
        // Don't retry client errors (auth, permissions, not found, validation).
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return count < 2;
      },
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemedClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY}>
        <QueryClientProvider client={queryClient}>
          <AuthTokenBridge>
            <BrowserRouter>
              <ToastProvider>
                <ConfirmProvider>
                  <SourceViewerProvider>
                    <App />
                  </SourceViewerProvider>
                </ConfirmProvider>
              </ToastProvider>
            </BrowserRouter>
          </AuthTokenBridge>
        </QueryClientProvider>
      </ThemedClerkProvider>
    </ErrorBoundary>
  </StrictMode>,
);
