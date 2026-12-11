import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/Toaster.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { CurrentUserProvider } from "@/contexts/current-user.tsx";
import { LanguageProvider } from "@/contexts/language.tsx";
import { reportError } from "@/lib/error-logger.ts";
import { ApiError } from "@/api/client.ts";
import App from "./App.tsx";
import "./index.css";

// Catch what React's error boundary can't: async rejections and errors thrown
// outside the render tree. Reported once, then left to the browser console.
window.addEventListener("error", (event) => {
  reportError(event.error ?? event.message, { source: "window.error" });
});
window.addEventListener("unhandledrejection", (event) => {
  reportError(event.reason, { source: "unhandledrejection" });
});

const NON_RETRYABLE_STATUS = new Set([400, 401, 403, 404, 405]);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiError && NON_RETRYABLE_STATUS.has(error.statusCode)) {
          return false;
        }
        return failureCount < 1;
      },
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      refetchIntervalInBackground: false,
      staleTime: 5_000,
      refetchInterval: (query) => {
        const err = query.state.error;
        if (
          err instanceof ApiError &&
          (err.statusCode === 401 ||
            err.statusCode === 403 ||
            err.statusCode === 404 ||
            err.statusCode === 405)
        ) {
          return false;
        }
        return 8_000;
      },
    },
  },
});

if (typeof BroadcastChannel !== "undefined") {
  try {
    const syncChannel = new BroadcastChannel("cirrus-ship-repair-sync");
    syncChannel.onmessage = (event) => {
      if (event.data?.type === "invalidate") {
        void queryClient.invalidateQueries();
      }
    };
    queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.mutation.state.status === "success") {
        try {
          syncChannel.postMessage({ type: "invalidate" });
        } catch {
          // Ignore closed channel or serialization errors
        }
      }
    });
  } catch {
    // Ignore environments where BroadcastChannel is restricted
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <CurrentUserProvider>
        <LanguageProvider>
          <ErrorBoundary>
            <MotionConfig reducedMotion="never" transition={{ type: "spring", stiffness: 380, damping: 32 }}>
              <App />
              <Toaster />
            </MotionConfig>
          </ErrorBoundary>
        </LanguageProvider>
      </CurrentUserProvider>
    </QueryClientProvider>
  </StrictMode>,
);
