import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/Toaster.tsx";
import { ErrorBoundary } from "@/components/ErrorBoundary.tsx";
import { CurrentUserProvider } from "@/contexts/current-user.tsx";
import { LanguageProvider } from "@/contexts/language.tsx";
import { reportError } from "@/lib/error-logger.ts";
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <CurrentUserProvider>
        <LanguageProvider>
          <ErrorBoundary>
            <App />
            <Toaster />
          </ErrorBoundary>
        </LanguageProvider>
      </CurrentUserProvider>
    </QueryClientProvider>
  </StrictMode>,
);
