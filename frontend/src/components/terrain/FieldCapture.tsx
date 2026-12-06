"use client";

import { CloudOff, Wifi } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { SurveyDraftList } from "@/components/addressing/SurveyDraftList";
import { SurveyForm } from "@/components/addressing/SurveyForm";
import { LOGIN_PATH, useAuth } from "@/hooks/useAuth";
import { useGps, useOnline, useSurveyDrafts, useSurveyStreets } from "@/hooks/useFieldSurvey";
import { OFFLINE_PROFILE_KEY, readCache, writeCache, type OfflineProfile } from "@/lib/offline/surveyStore";

/**
 * Offline field survey page (/terrain): the same survey form as the map site, without the map,
 * so that it still opens without network (service worker). Surveys stay on the phone until sent.
 */
export function FieldCapture() {
  const { status, user, can, apiReachable } = useAuth();
  const [offlineProfile, setOfflineProfile] = useState<OfflineProfile | null>(null);
  const online = useOnline();
  const gps = useGps();
  const { streets, from: streetsFrom } = useSurveyStreets(online);
  const survey = useSurveyDrafts();

  // Online: remember who is surveying, so that the page still works after an offline reload.
  useEffect(() => {
    if (user && user.is_active && user.permissions.collect_addresses) {
      writeCache(OFFLINE_PROFILE_KEY, { name: user.name, role_label: user.role_label } satisfies OfflineProfile).catch(() => undefined);
    }
  }, [user]);

  // Offline (API unreachable): use the profile remembered on this phone. Sending still needs a valid session.
  useEffect(() => {
    if (status !== "ready" || user || apiReachable) return;
    let current = true;
    readCache<OfflineProfile | null>(OFFLINE_PROFILE_KEY).then(
      (profile) => current && setOfflineProfile(profile ?? null),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [status, user, apiReachable]);

  // Offline page loads: cache of the page and its scripts (production only).
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/terrain" }).catch(() => undefined);
  }, []);

  if (status === "loading") return <Shell><p className="text-sm text-muted">Vérification de la session…</p></Shell>;
  const agent = user ? { name: user.name, role_label: user.role_label } : offlineProfile;
  if (!agent) {
    return (
      <Shell>
        <p className="text-sm">
          {apiReachable
            ? "Connectez-vous avec un compte agent de terrain."
            : "Hors ligne : connectez-vous une première fois avec le réseau sur ce téléphone pour pouvoir travailler sans connexion."}
        </p>
        <Link href={`${LOGIN_PATH}?next=/terrain`} className="inline-block rounded-md bg-accent px-3 py-2 text-sm font-medium text-canvas">
          Connexion
        </Link>
      </Shell>
    );
  }
  if (user && !can("collect_addresses")) {
    return (
      <Shell>
        <p className="text-sm">Votre rôle ({user.role_label}) ne permet pas de relever des adresses.</p>
        <Link href="/" className="text-sm text-accent hover:underline">
          Retour à la carte
        </Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate text-muted">
          {agent.name} · {agent.role_label}
          {!user && " · profil hors ligne"}
        </span>
        <span className={`flex items-center gap-1 font-medium ${online ? "text-success" : "text-warning"}`} role="status">
          {online ? <Wifi className="size-3.5" aria-hidden /> : <CloudOff className="size-3.5" aria-hidden />}
          {online ? "En ligne" : "Hors ligne"}
        </span>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
        <h2 className="text-sm font-semibold">Nouveau relevé</h2>
        <SurveyForm gps={gps} streets={streets} streetsFrom={streetsFrom} onSave={survey.save} />
      </div>

      <div className="rounded-xl border border-border bg-surface p-3">
        <SurveyDraftList
          drafts={survey.drafts}
          streets={streets}
          online={online}
          sending={survey.sending}
          storageError={survey.storageError}
          onSend={survey.sendAll}
          onRemove={survey.remove}
          onClearSent={survey.clearSent}
          returnPath="/terrain"
        />
      </div>

      <Link href="/" className="block text-center text-xs text-accent hover:underline">
        Ouvrir la carte
      </Link>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="h-dvh overflow-y-auto bg-canvas text-foreground">
      <div className="mx-auto max-w-md space-y-3 p-4">
        <h1 className="text-base font-semibold">Saisie terrain · adressage</h1>
        {children}
      </div>
    </main>
  );
}
