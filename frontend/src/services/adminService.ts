import { API_BASE_URL } from "@/config/app";
import { fetchJson, sendJson } from "@/lib/http";
import type { AuditLogEntry, AuthUser, CreateUserInput, Paginated, UserRole } from "@/types/auth";

const ADMIN_URL = `${API_BASE_URL}/v1/admin`;

export function listUsers(filters: { q?: string; role?: UserRole | ""; page?: number }, signal?: AbortSignal): Promise<Paginated<AuthUser>> {
  const params = new URLSearchParams({ per_page: "50", page: String(filters.page ?? 1) });
  if (filters.q) params.set("q", filters.q);
  if (filters.role) params.set("role", filters.role);
  return fetchJson<Paginated<AuthUser>>(`${ADMIN_URL}/users?${params}`, { signal, cache: "no-store" });
}

/** Accounts are created by administrators only (no public registration). */
export function createUser(input: CreateUserInput): Promise<AuthUser> {
  return sendJson<{ data: AuthUser }>(`${ADMIN_URL}/users`, "POST", input).then((response) => response.data);
}

export function updateUser(id: number, changes: { role?: UserRole; is_active?: boolean; school_id?: number | null }): Promise<AuthUser> {
  return sendJson<{ data: AuthUser }>(`${ADMIN_URL}/users/${id}`, "PATCH", changes).then((response) => response.data);
}

export function listAuditLogs(filters: { action?: string; page?: number }, signal?: AbortSignal): Promise<Paginated<AuditLogEntry>> {
  const params = new URLSearchParams({ per_page: "50", page: String(filters.page ?? 1) });
  if (filters.action) params.set("action", filters.action);
  return fetchJson<Paginated<AuditLogEntry>>(`${ADMIN_URL}/audit-logs?${params}`, { signal, cache: "no-store" });
}
