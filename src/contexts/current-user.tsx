// Session provider -- copied/adapted from ems-frontend/src/contexts/
// current-user.tsx verbatim (same backend, same login/token/SSO/401
// mechanism; "use the same authentication method as ems-frontend...
// reuse its patterns, do not invent a new scheme").
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { login as apiLogin, fetchMe, ssoHydrate, ssoLogout } from "@/api/auth.ts";
import { AUTH_TOKEN_STORAGE_KEY, setAuthToken, setUnauthorizedHandler, ApiError } from "@/api/client.ts";
import type { User } from "@/api/users.ts";

const TOKEN_KEY = AUTH_TOKEN_STORAGE_KEY;

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Keep the current session in memory when browser storage is unavailable.
  }
}

function clearStoredToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // The in-memory session still clears when browser storage is unavailable.
  }
}

type CurrentUserContextValue = {
  token: string | null;
  user: User | null;
  roles: string[];
  permissions: string[];
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (code: string) => boolean;
  currentUserId: string | null;
};

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(readStoredToken);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    setAuthToken(token);
  }, [token]);

  const clearSession = useCallback(() => {
    clearStoredToken();
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setRoles([]);
    setPermissions([]);
    queryClient.clear();
    try {
      sessionStorage.removeItem("sr_recent_routes");
    } catch {
      // Ignore storage errors
    }
  }, [queryClient]);

  // A 401 only means "your session expired" when the user was actually signed
  // in. On a cold start with a stale token (or a failed login attempt) the
  // redirect to /login should stay silent. Multiple parallel requests can all
  // 401 at once, so throttle the notice.
  const wasAuthenticated = useRef(false);
  const lastExpiredNotice = useRef(0);
  const loggingOut = useRef(false);

  useEffect(() => {
    wasAuthenticated.current = !!user;
  }, [user]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      const now = Date.now();
      if (!loggingOut.current && wasAuthenticated.current && now - lastExpiredNotice.current > 3000) {
        lastExpiredNotice.current = now;
        toast.error("Your session expired. Please sign in again.");
      }
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Hydrate from a stored token (GET /auth/me), or -- if there is none --
  // try the shared-cookie SSO bridge once before giving up, exactly as
  // ems-frontend does (same backend, same shared `ems_sso` cookie).
  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setIsLoading(true);
      ssoHydrate()
        .then((res) => {
          if (cancelled) return;
          writeStoredToken(res.accessToken);
          setAuthToken(res.accessToken);
          setToken(res.accessToken);
          setUser(res.user);
          setRoles(res.roles);
          setPermissions(res.permissions);
        })
        .catch(() => {
          // No session anywhere -- show the normal login page.
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
    setIsLoading(true);
    fetchMe()
      .then((res) => {
        if (cancelled) return;
        setUser(res.user);
        setRoles(res.roles);
        setPermissions(res.permissions);
      })
      .catch((err) => {
        if (cancelled) return;
        // Only clear session when the backend explicitly rejects the token (401/403).
        // Transient network blips or 5xx errors should NOT log the user out.
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, clearSession]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_KEY) return;
      const nextToken = event.newValue;
      setAuthToken(nextToken);
      setToken(nextToken);
      if (!nextToken) {
        setUser(null);
        setRoles([]);
        setPermissions([]);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const login = async (username: string, password: string) => {
    let result;
    try {
      result = await apiLogin(username, password);
    } catch (err) {
      throw err instanceof ApiError ? err : new Error("Login failed");
    }

    writeStoredToken(result.accessToken);
    setAuthToken(result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
    setRoles(result.roles);
    setPermissions(result.permissions);
  };

  // The cookie-clearing request finishes BEFORE the local session clears --
  // same ordering reason as ems-frontend (clearing the token synchronously
  // would re-run the hydrate effect, racing an in-flight logout).
  const logout = async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
      await ssoLogout();
    } catch {
      // Best-effort -- the local session clears regardless.
    } finally {
      clearSession();
      loggingOut.current = false;
    }
  };

  const hasPermission = (code: string) => permissions.includes(code);

  return (
    <CurrentUserContext.Provider
      value={{
        token,
        user,
        roles,
        permissions,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        hasPermission,
        currentUserId: user?.id ?? null,
      }}
    >
      {children}
    </CurrentUserContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCurrentUser() {
  const ctx = useContext(CurrentUserContext);
  if (!ctx) throw new Error("useCurrentUser must be used within CurrentUserProvider");
  return ctx;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = useCurrentUser;
