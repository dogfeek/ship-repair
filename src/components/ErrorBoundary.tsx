import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { reportError } from "@/lib/error-logger.ts";

// Last line of defence: an unexpected render/effect error shows a recovery
// screen instead of a blank white page. Async/API failures are still handled
// at their call sites; this only catches errors React can't recover from.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, { source: "ErrorBoundary", componentStack: info.componentStack });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-danger-tint text-danger">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-display text-[40px] leading-none tracking-[0.01em] text-ink">
            Something went wrong
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-ink-muted">
            This screen hit an unexpected error. Reloading usually fixes it — your saved data has not
            been affected.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Button variant="primary" onClick={() => window.location.reload()}>
              Reload page
            </Button>
            <Button variant="secondary" onClick={() => window.location.assign("/vessels")}>
              Back to Vessels
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
