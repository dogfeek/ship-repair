// Maps to /auth -- login + session resolution. Copied/adapted from
// ems-frontend/src/api/auth.ts verbatim (same backend, same mechanism).
import { apiClientWithCookies } from "./client.ts";
import type { User } from "./users.ts";

export type SessionResult = {
  accessToken: string;
  user: User;
  roles: string[];
  permissions: string[];
};

export type MeResult = {
  user: User;
  roles: string[];
  permissions: string[];
};

export function login(username: string, password: string): Promise<SessionResult> {
  return apiClientWithCookies.post<SessionResult>("/auth/login", {
    username,
    password,
  });
}

export function fetchMe(): Promise<MeResult> {
  return apiClientWithCookies.get<MeResult>("/auth/me");
}

export function ssoHydrate(): Promise<SessionResult> {
  return apiClientWithCookies.get<SessionResult>("/auth/sso");
}

export function ssoLogout(): Promise<unknown> {
  return apiClientWithCookies.post("/auth/logout");
}
