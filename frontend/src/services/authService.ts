import { API_BASE_URL } from "@/config/app";
import { fetchJson, sendJson } from "@/lib/http";
import type { AuthUser, LoginInput, PasswordInput } from "@/types/auth";

const AUTH_URL = `${API_BASE_URL}/v1/auth`;
const PROFILE_URL = `${API_BASE_URL}/v1/profile`;

/** Current user, or null for a visitor. */
export function getCurrentUser(signal?: AbortSignal): Promise<AuthUser | null> {
  return fetchJson<{ data: AuthUser | null }>(`${AUTH_URL}/user`, { signal, cache: "no-store" }).then((response) => response.data);
}

export function login(input: LoginInput): Promise<AuthUser> {
  return sendJson<{ data: AuthUser }>(`${AUTH_URL}/login`, "POST", input).then((response) => response.data);
}

export function logout(): Promise<void> {
  return fetchJson<void>(`${AUTH_URL}/logout`, { method: "POST" });
}

export function updateProfile(input: { name: string; email: string }): Promise<AuthUser> {
  return sendJson<{ data: AuthUser }>(PROFILE_URL, "PUT", input).then((response) => response.data);
}

export function updatePassword(input: PasswordInput): Promise<void> {
  return sendJson<void>(`${PROFILE_URL}/password`, "PUT", input);
}
