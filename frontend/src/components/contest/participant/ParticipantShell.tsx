"use client";

import { Camera, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { CONTEST_LOGIN_PATH, CONTEST_NAME, CONTEST_REGISTRATION_PATH, CONTEST_SPACE_PATH } from "@/config/contest";
import { useAuth } from "@/hooks/useAuth";
import { ParticipantContext, type ParticipantContextValue } from "@/hooks/useParticipant";
import { syncPendingSubmissions } from "@/lib/contest/submissionSync";
import { isAbortError, toError } from "@/lib/http";
import { CONTEST_OFFLINE_PROFILE_KEY, readContestCache, writeContestCache } from "@/lib/offline/contestQueue";
import { cn } from "@/lib/cn";
import { getMyProfile } from "@/services/contestService";
import type { AsyncState } from "@/types/async";
import type { ParticipantProfile } from "@/types/contest";

/** Profile kept on the phone for offline use (cleared on logout). */
interface OfflineParticipant {
  user_id: number;
  profile: ParticipantProfile;
}

const TABS = [
  { href: CONTEST_SPACE_PATH, label: "Accueil" },
  { href: `${CONTEST_SPACE_PATH}/secteurs`, label: "Carte des secteurs" },
  { href: `${CONTEST_SPACE_PATH}/photo`, label: "Prendre une photo" },
  { href: `${CONTEST_SPACE_PATH}/envois`, label: "Mes envois" },
] as const;

/**
 * Participant space: a single header (logo, tabs, logout) and the participant's profile for
 * every tab. Not logged in → SMS login; not registered yet → registration form.
 */
export function ParticipantShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status, user, logout, apiReachable } = useAuth();
  const [profile, setProfileState] = useState<AsyncState<ParticipantProfile>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  const [offlineUserId, setOfflineUserId] = useState<number | null>(null);
  const userId = user?.id ?? offlineUserId;
  const offline = status === "ready" && !user && !apiReachable;

  useEffect(() => {
    if (status !== "ready") return;
    if (!user) {
      if (apiReachable) {
        router.replace(CONTEST_LOGIN_PATH);
        return;
      }
      // No network: the space still opens with the profile last seen on this phone.
      let cancelled = false;
      readContestCache<OfflineParticipant | null>(CONTEST_OFFLINE_PROFILE_KEY).then(
        (cached) => {
          if (cancelled) return;
          if (!cached) {
            setProfileState({ status: "error", error: new Error("Pas de connexion. Connecte-toi une première fois avec du réseau pour utiliser ton espace hors ligne.") });
            return;
          }
          setOfflineUserId(cached.user_id);
          setProfileState({ status: "success", data: cached.profile });
        },
        () => !cancelled && setProfileState({ status: "error", error: new Error("Pas de connexion et stockage local indisponible.") }),
      );
      return () => {
        cancelled = true;
      };
    }
    if (user.role !== "participant") return;
    const controller = new AbortController();
    getMyProfile(controller.signal).then(
      (data) => {
        if (!data.registered) {
          router.replace(CONTEST_REGISTRATION_PATH);
          return;
        }
        setProfileState({ status: "success", data });
        writeContestCache(CONTEST_OFFLINE_PROFILE_KEY, { user_id: user.id, profile: data } satisfies OfflineParticipant).catch(() => undefined);
      },
      (error: unknown) => {
        if (!isAbortError(error)) setProfileState({ status: "error", error: toError(error) });
      },
    );
    return () => controller.abort();
  }, [status, user, apiReachable, router, attempt]);

  // Photos taken offline leave as soon as possible: on arrival, when the network returns.
  useEffect(() => {
    if (!user || user.role !== "participant") return;
    const sync = () => void syncPendingSubmissions(user.id).catch(() => undefined);
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [user]);

  // Lets the space (capture page included) open again without network.
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: CONTEST_SPACE_PATH }).catch(() => undefined);
    }
  }, []);

  const setProfile = useCallback((data: ParticipantProfile) => setProfileState({ status: "success", data }), []);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const value = useMemo<ParticipantContextValue>(() => ({ profile, setProfile, reload, userId, offline }), [profile, setProfile, reload, userId, offline]);

  if (status === "ready" && user && user.role !== "participant") {
    return (
      <main className="mx-auto max-w-lg flex-1 px-4 py-16 text-center">
        <p>Cet espace est celui des participants. Vous êtes connecté avec un compte du personnel.</p>
        <Link href="/" className="mt-4 inline-block text-heritage-sky-deep underline">
          Aller à la carte Djibouti Map
        </Link>
      </main>
    );
  }

  return (
    <ParticipantContext.Provider value={value}>
      <header className="sticky top-0 z-40 border-b border-heritage-sand bg-heritage-paper/95">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5">
          <Link href={CONTEST_SPACE_PATH} className="flex shrink-0 items-center gap-2 font-semibold">
            <span className="flex size-8 items-center justify-center rounded-full bg-heritage-green text-white">
              <Camera className="size-4" aria-hidden />
            </span>
            <span className="hidden sm:inline">{CONTEST_NAME}</span>
          </Link>
          <nav aria-label="Mon espace" className="flex flex-1 gap-1 overflow-x-auto text-sm">
            {TABS.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={pathname === tab.href ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-md px-3 py-1.5",
                  pathname === tab.href ? "bg-heritage-sky-deep font-semibold text-white" : "text-heritage-ink/70 hover:bg-heritage-sand/60",
                )}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
          <button type="button" onClick={() => void logout()} className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-heritage-ink/70 hover:bg-heritage-sand/60" aria-label="Se déconnecter">
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </div>
      </header>
      <main className="flex-1">
        {offline && (
          <p role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
            Hors ligne : tes photos sont gardées sur le téléphone et partiront dès le retour du réseau.
          </p>
        )}
        {profile.status === "loading" && <p className="px-4 py-16 text-center text-heritage-ink/60">Chargement de ton espace…</p>}
        {profile.status === "error" && (
          <div role="alert" className="px-4 py-16 text-center">
            <p className="text-heritage-red">{profile.error.message}</p>
            <button type="button" onClick={reload} className="mt-3 underline">
              Réessayer
            </button>
          </div>
        )}
        {profile.status === "success" && children}
      </main>
    </ParticipantContext.Provider>
  );
}
