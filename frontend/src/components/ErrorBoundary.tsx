import { Component, type ErrorInfo, type ReactNode } from "react";

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled UI error", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const isChunkError = /Loading chunk|dynamically imported module/i.test(this.state.error.message);
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-6">
        <div className="max-w-md text-center">
          <p className="eyebrow">Something broke</p>
          <h1 className="mt-2 text-3xl">
            {isChunkError ? "A new version is available." : "This page hit an unexpected error."}
          </h1>
          <p className="mt-3 text-sm text-muted">
            {isChunkError
              ? "Reload to get the latest version of Eastern Tides."
              : "Reloading usually fixes it. If it keeps happening, let your course administrator know."}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 h-9 rounded-md bg-tide px-4 text-sm font-medium text-on-accent hover:bg-tide-hover"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
