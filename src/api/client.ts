import { reportError } from "@/lib/error-logger.ts";

// Centralized typed fetch client for ems-backend's REST API -- copied
// verbatim from ems-frontend/src/api/client.ts (same backend, same error
// shape, same auth/401 mechanism; "use the same authentication method as
// ems-frontend... reuse its patterns, do not invent a new scheme").
//
// Normalizes the ACTUAL NestJS error shape (ValidationPipe / rethrowDbError):
//   { "statusCode": 400, "message": "...", "error": "Bad Request" }
// (message can also be a string[] from class-validator -- joined below.)
const rawBaseUrl =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  "https://api.cirrusmarine.site/api/v1/ems";

export const BASE_URL = rawBaseUrl.replace(/\/+$/, "");

export class ApiError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly messages: string[];

  constructor(statusCode: number, message: string, error: string, messages?: string[]) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.error = error;
    this.messages = messages && messages.length > 0 ? messages : [message];
  }
}

type NestErrorBody = {
  statusCode: number;
  message: string | string[];
  error?: string;
};

export const AUTH_TOKEN_STORAGE_KEY = "shiprepair.authToken";

function readPersistedAuthToken(): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

let authToken: string | null = readPersistedAuthToken();
export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  if (!authToken) {
    authToken = readPersistedAuthToken();
  }
  return authToken;
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

async function parseResponse<T>(res: Response, path: string): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") ?? "";
  const raw = await res.text();

  // Parse defensively: a proxy/HTML error page shouldn't surface as a
  // SyntaxError, and an empty body shouldn't crash a caller expecting JSON.
  let body: unknown = undefined;
  if (raw) {
    if (contentType.includes("application/json")) {
      try {
        body = JSON.parse(raw);
      } catch {
        body = undefined;
      }
    } else {
      body = raw;
    }
  }

  if (!res.ok) {
    const isAuthLifecyclePath =
      path.startsWith("/auth/login") ||
      path.startsWith("/auth/sso") ||
      path.startsWith("/auth/logout") ||
      path.startsWith("/auth/me");
    if (res.status === 401 && !isAuthLifecyclePath) {
      unauthorizedHandler?.();
    }
    const errBody = body as NestErrorBody | undefined;
    const fallback = res.statusText || `Request failed (${res.status})`;
    const messages = errBody?.message
      ? Array.isArray(errBody.message)
        ? errBody.message
        : [errBody.message]
      : [];
    const message = messages.length > 0 ? messages.join("; ") : fallback;
    const apiError = new ApiError(res.status, message, errBody?.error ?? res.statusText, messages);
    // 4xx are user-facing (handled at the call site); 5xx are ours to know about.
    if (res.status >= 500) {
      reportError(apiError, { source: "api", path, status: res.status });
    }
    throw apiError;
  }

  return body as T;
}

export function authHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(),
        ...init?.headers,
      },
    });
  } catch {
    // fetch only rejects on network-level failures (server down, DNS,
    // CORS). Normalize it to ApiError so every caller's existing
    // `err instanceof ApiError` branch can show a useful message.
    const err = new ApiError(0, "Can't reach the server. Check your connection and try again.", "Network Error");
    reportError(err, { source: "api.network", path });
    throw err;
  }
  return parseResponse<T>(res, path);
}

export const apiClient = {
  get: <T>(path: string): Promise<T> => request<T>(path),
  post: <T>(path: string, data?: unknown): Promise<T> =>
    request<T>(path, { method: "POST", body: data !== undefined ? JSON.stringify(data) : undefined }),
  patch: <T>(path: string, data?: unknown): Promise<T> =>
    request<T>(path, { method: "PATCH", body: data !== undefined ? JSON.stringify(data) : undefined }),
  delete: <T>(path: string): Promise<T> => request<T>(path, { method: "DELETE" }),
};

// The three auth calls that need the browser to actually send/receive the
// shared `ems_sso` cookie (login, the SSO-hydrate check, logout) -- same
// reason/shape as ems-frontend's own apiClientWithCookies.
export const apiClientWithCookies = {
  post: <T>(path: string, data?: unknown): Promise<T> =>
    request<T>(path, { method: "POST", body: data !== undefined ? JSON.stringify(data) : undefined, credentials: "include" }),
  get: <T>(path: string): Promise<T> => request<T>(path, { credentials: "include" }),
};
