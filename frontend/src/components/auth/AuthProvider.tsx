"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { AuthContext, type AuthContextValue } from "@/hooks/useAuth";
import { HttpError, isAbortError, SESSION_LOST_EVENT } from "@/lib/http";
import { OFFLINE_PROFILE_KEY, writeCache } from "@/lib/offline/surveyStore";
import * as authService from "@/services/authService";
import type { AuthUser, LoginInput, UserPermissions } from "@/types/auth";
import type { DataStatus } from "@/types/geography";

/**
 * Holds the Sanctum session state for every page (map, /login, /terrain). The session itself
 * is an HttpOnly cookie managed by the browser: no token is ever stored in JavaScript.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [apiReachable, setApiReachable] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setUserState(await authService.getCurrentUser());
      setApiReachable(true);
    } catch (error) {
      // API unreachable: behave as a visitor (reading stays available).
      if (!isAbortError(error)) {
        setUserState(null);
        setApiReachable(error instanceof HttpError);
      }
    } finally {
      setStatus("ready");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    authService.getCurrentUser(controller.signal).then(
      (current) => {
        setUserState(current);
        setApiReachable(true);
        setStatus("ready");
      },
      (error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setUserState(null);
        setApiReachable(error instanceof HttpError);
        setStatus("ready");
      },
    );

    // A write answered 401: the session ended (expiry, logout elsewhere, deactivation).
    const onSessionLost = () => void refresh();
    window.addEventListener(SESSION_LOST_EVENT, onSessionLost);
    return () => {
      controller.abort();
      window.removeEventListener(SESSION_LOST_EVENT, onSessionLost);
    };
  }, [refresh]);

  const login = useCallback(async (input: LoginInput) => {
    const current = await authService.login(input);
    setUserState(current);
    return current;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUserState(null);
      // Shared phones: forget the offline field profile on logout.
      await writeCache(OFFLINE_PROFILE_KEY, null).catch(() => undefined);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const can = (permission: keyof UserPermissions) => Boolean(user?.is_active && user.permissions[permission]);
    return {
      status,
      user,
      apiReachable,
      login,
      logout,
      setUser: setUserState,
      refresh,
      can,
      canModify: (dataStatus: DataStatus) => can("manage_geography") && (dataStatus !== "official" || can("certify_data")),
    };
  }, [status, user, apiReachable, login, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
