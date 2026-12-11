// Session provider -- hardened against transient 401s, network blips,
// and cold-start race conditions while keeping the 24h JWT & SSO contract.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { login as apiLogin, fetchMe, ssoHydrate, ssoLogout } from "@/api/auth.ts";
import { AUTH_TOKEN_STORAGE_KEY, BASE_URL, getAuthToken, setAuthToken, setUnauthorizedHandler, ApiError } from "@/api/client.ts";
import { clearInventoryImageUrlCache } from "@/api/inventory-requisitions.ts";
import type { User } from "@/api/users.ts";

const TOKEN_KEY = AUTH_TOKEN_STORAGE_KEY;
const PROFILE_KEY = "shiprepair.authProfile";

type StoredProfile = {
  user: User;
  roles: string[];
  permissions: string[];
};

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

function readStoredProfile(): StoredProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredProfile>;
    if (!parsed?.user || !Array.isArray(parsed.roles) || !Array.isArray(parsed.permissions)) {
      return null;
    }
    return {
      user: parsed.user,
      roles: parsed.roles,
      permissions: parsed.permissions,
    };
  } catch {
    return null;
  }
}

function writeStoredProfile(profile: StoredProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Keep session in memory if storage is unavailable.
  }
}

function clearStoredProfile(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return Date.now() >= payload.exp * 1000;
  } catch {
    return false;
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

  const [initialSession] = useState(() => {
    const storedToken = readStoredToken();
    if (!storedToken || isTokenExpired(storedToken)) {
      if (storedToken) {
        clearStoredToken();
        clearStoredProfile();
      }
      return { token: null as string | null, profile: null as StoredProfile | null };
    }
    return { token: storedToken, profile: readStoredProfile() };
  });

  const [token, setToken] = useState<string | null>(initialSession.token);
  const [user, setUser] = useState<User | null>(initialSession.profile?.user ?? null);
  const [roles, setRoles] = useState<string[]>(initialSession.profile?.roles ?? []);
  const [permissions, setPermissions] = useState<string[]>(initialSession.profile?.permissions ?? []);
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialSession.profile);

  useEffect(() => {
    setAuthToken(token);
  }, [token]);

  const clearSession = useCallback(() => {
    clearStoredToken();
    clearStoredProfile();
    clearInventoryImageUrlCache();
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

  const wasAuthenticated = useRef(Boolean(initialSession.profile?.user));
  const lastExpiredNotice = useRef(0);
  const loggingOut = useRef(false);
  const justLoggedInTokenRef = useRef<string | null>(null);
  const skipNextSsoHydrateRef = useRef(false);
  const verifying401Ref = useRef<Promise<void> | null>(null);

  useEffect(() => {
    wasAuthenticated.current = !!user;
  }, [user]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (loggingOut.current) return;
      if (verifying401Ref.current) return;

      const currentToken = getAuthToken();
      if (!currentToken || isTokenExpired(currentToken)) {
        const now = Date.now();
        if (wasAuthenticated.current && now - lastExpiredNotice.current > 3000) {
          lastExpiredNotice.current = now;
          toast.error("Your session expired. Please sign in again.");
        }
        clearSession();
        return;
      }

      const checkedToken = currentToken;
      // Single-flight verification against /auth/me before kicking the user out:
      // prevents a single stray 401 from an unrelated endpoint or cold blip from
      // logging out an otherwise valid 24h session.
      verifying401Ref.current = fetch(`${BASE_URL}/auth/me`, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${checkedToken}`,
        },
      })
        .then((res) => {
          if (res.status === 401 && getAuthToken() === checkedToken) {
            const now = Date.now();
            if (wasAuthenticated.current && now - lastExpiredNotice.current > 3000) {
              lastExpiredNotice.current = now;
              toast.error("Your session expired. Please sign in again.");
            }
            clearSession();
          }
        })
        .catch(() => {
          // Transient network error -- keep current session intact.
        })
        .finally(() => {
          verifying401Ref.current = null;
        });
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      if (skipNextSsoHydrateRef.current) {
        skipNextSsoHydrateRef.current = false;
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      ssoHydrate()
        .then((res) => {
          if (cancelled) return;
          queryClient.clear();
          justLoggedInTokenRef.current = res.accessToken;
          writeStoredToken(res.accessToken);
          writeStoredProfile({ user: res.user, roles: res.roles, permissions: res.permissions });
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

    if (justLoggedInTokenRef.current === token) {
      justLoggedInTokenRef.current = null;
      setIsLoading(false);
      return;
    }

    const hasCachedProfile = Boolean(readStoredProfile());
    if (!hasCachedProfile) {
      setIsLoading(true);
    }

    const hydrateMe = async (attempt = 0): Promise<void> => {
      try {
        const res = await fetchMe();
        if (cancelled) return;
        writeStoredProfile({ user: res.user, roles: res.roles, permissions: res.permissions });
        setUser(res.user);
        setRoles(res.roles);
        setPermissions(res.permissions);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 403)) {
          clearSession();
          return;
        }
        if (attempt < 1) {
          await new Promise((r) => setTimeout(r, 1500));
          if (!cancelled) {
            await hydrateMe(attempt + 1);
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void hydrateMe(0);

    return () => {
      cancelled = true;
    };
  }, [token, clearSession, queryClient]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null) {
        setAuthToken(null);
        setToken(null);
        setUser(null);
        setRoles([]);
        setPermissions([]);
        queryClient.clear();
        return;
      }
      if (event.key === TOKEN_KEY) {
        const nextToken = event.newValue;
        setAuthToken(nextToken);
        setToken(nextToken);
        queryClient.clear();
        if (!nextToken) {
          setUser(null);
          setRoles([]);
          setPermissions([]);
        }
      } else if (event.key === PROFILE_KEY && event.newValue) {
        const cached = readStoredProfile();
        if (cached) {
          setUser(cached.user);
          setRoles(cached.roles);
          setPermissions(cached.permissions);
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [queryClient]);

  const login = async (username: string, password: string) => {
    let result;
    try {
      result = await apiLogin(username, password);
    } catch (err) {
      throw err instanceof ApiError ? err : new Error("Login failed");
    }

    skipNextSsoHydrateRef.current = false;
    queryClient.clear();
    justLoggedInTokenRef.current = result.accessToken;
    writeStoredToken(result.accessToken);
    writeStoredProfile({
      user: result.user,
      roles: result.roles,
      permissions: result.permissions,
    });
    setAuthToken(result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
    setRoles(result.roles);
    setPermissions(result.permissions);
    setIsLoading(false);
  };

  const logout = async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
      await ssoLogout();
    } catch {
      // Best-effort -- the local session clears regardless.
    } finally {
      skipNextSsoHydrateRef.current = true;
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
