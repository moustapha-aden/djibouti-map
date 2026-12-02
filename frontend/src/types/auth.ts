export type UserRole = "admin" | "manager" | "agent" | "viewer";

/** Abilities computed by the API (single source of truth); the interface only mirrors them. */
export interface UserPermissions {
  manage_geography: boolean;
  certify_data: boolean;
  collect_addresses: boolean;
  validate_addresses: boolean;
  manage_users: boolean;
  view_audit_logs: boolean;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  role_label: string;
  is_active: boolean;
  /** First login: the password given by the administrator must be replaced. */
  must_change_password: boolean;
  permissions: UserPermissions;
  last_login_at: string | null;
  created_at: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
  remember: boolean;
}

/** Account created by an administrator (there is no public registration). */
export interface CreateUserInput {
  name: string;
  email: string;
  role: UserRole;
  password: string;
  password_confirmation: string;
}

export interface PasswordInput {
  current_password: string;
  password: string;
  password_confirmation: string;
}

/** One entry of the activity journal. */
export interface AuditLogEntry {
  id: number;
  action: string;
  user_id: number | null;
  actor: string | null;
  subject_type: string | null;
  subject_id: number | null;
  subject_label: string | null;
  changes: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

/** Laravel paginated resource collection. */
export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}
