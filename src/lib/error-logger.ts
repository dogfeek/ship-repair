// Single place to send unexpected errors. Always logs to the console; if
// VITE_ERROR_REPORT_URL is configured (Sentry tunnel, Logtail, a small
// collector, ...) the same payload is POSTed there too -- no extra
// dependency, and reporting failures never affect the app.
type ErrorContext = Record<string, unknown>;

const REPORT_URL = import.meta.env.VITE_ERROR_REPORT_URL;

function toPayload(error: unknown, context: ErrorContext) {
  const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Unknown error");
  return {
    name: err.name,
    message: err.message,
    stack: err.stack,
    context,
    url: typeof window !== "undefined" ? window.location.href : undefined,
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
    timestamp: new Date().toISOString(),
  };
}

export function reportError(error: unknown, context: ErrorContext = {}): void {
  const payload = toPayload(error, context);
  console.error("[error]", payload.message, context, error);

  if (!REPORT_URL) return;

  try {
    const body = JSON.stringify(payload);
    // sendBeacon survives a tab close and never throws for the caller.
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon(REPORT_URL, new Blob([body], { type: "application/json" }))) return;
    }
    void fetch(REPORT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // Best effort only.
    });
  } catch {
    // Reporting must never break the app.
  }
}
