import { createContext, useContext } from "react";

import type { AuthUser, LoginInput, UserPermissions } from "@/types/auth";
import type { DataStatus } from "@/types/geography";

/** Dedicated login page: no login control is shown on the public map. */
export const LOGIN_PATH = "/login";

export interface AuthContextValue {
  /** "loading" until the session has been checked once. */
  status: "loading" | "ready";
  user: AuthUser | null;
  /** False when the last session check could not reach the API (no network). */
  apiReachable: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  /** Replaces the user after a profile change. */
  setUser: (user: AuthUser) => void;
  refresh: () => Promise<void>;
  /** Mirrors a permission computed by the API (false for visitors). */
  can: (permission: keyof UserPermissions) => boolean;
  /** Same rule as the API: official records are reserved to users who can certify data. */
  canModify: (status: DataStatus) => boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Session and permissions. Hiding a control is only comfort: every write is checked
 * again by the API (Sanctum session + roles).
 */
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}
