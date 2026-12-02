"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { HttpError, toError } from "@/lib/http";
import { deleteDraft, listDrafts, readCache, saveDraft, writeCache } from "@/lib/offline/surveyStore";
import { listStreets, sendSurvey } from "@/services/addressingService";
import type { Street, SurveyDraft } from "@/types/addressing";

const STREETS_CACHE_KEY = "streets";

/** A located point of a door: GPS fix, or a point touched on the map (accuracy unknown). */
export interface SurveyPoint {
  longitude: number;
  latitude: number;
  /** Metres; null when the point was placed on the map by hand. */
  accuracy: number | null;
}

function subscribeToConnectivity(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Browser connectivity (navigator.onLine), true while rendering on the server. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeToConnectivity, () => navigator.onLine, () => true);
}

/** Live GPS position (high accuracy) while the component is mounted. */
export function useGps() {
  const [fix, setFix] = useState<SurveyPoint | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const supported = typeof navigator === "undefined" || "geolocation" in navigator;
  const error = supported ? failure : "Cet appareil ne fournit pas de position GPS.";

  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (position) => {
        setFailure(null);
        setFix({ longitude: position.coords.longitude, latitude: position.coords.latitude, accuracy: position.coords.accuracy });
      },
      (problem) =>
        setFailure(
          problem.code === problem.PERMISSION_DENIED
            ? "Accès à la position refusé : autorisez la localisation pour ce site."
            : "Position GPS indisponible : placez-vous à découvert.",
        ),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  return { fix, error };
}

/** Streets: from the API when online (then kept on the phone), from the phone otherwise. */
export function useSurveyStreets(online: boolean) {
  const [streets, setStreets] = useState<Street[]>([]);
  const [from, setFrom] = useState<"network" | "cache" | null>(null);

  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const fresh = await listStreets();
        await writeCache(STREETS_CACHE_KEY, fresh).catch(() => undefined);
        if (current) {
          setStreets(fresh);
          setFrom("network");
        }
      } catch {
        const cached = await readCache<Street[]>(STREETS_CACHE_KEY).catch(() => undefined);
        if (current && cached) {
          setStreets(cached);
          setFrom("cache");
        }
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [online]);

  return { streets, from };
}

export interface SendOutcome {
  sent: number;
  sessionExpired: boolean;
  networkDown: boolean;
}

/** Surveys kept on the phone (IndexedDB) until they are sent; shared by /terrain and the map site. */
export function useSurveyDrafts() {
  const [drafts, setDrafts] = useState<SurveyDraft[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    try {
      setDrafts(await listDrafts());
    } catch (failure) {
      setStorageError(toError(failure).message);
    }
  }, []);

  useEffect(() => {
    let current = true;
    listDrafts().then(
      (stored) => current && setDrafts(stored),
      (failure: unknown) => current && setStorageError(toError(failure).message),
    );
    return () => {
      current = false;
    };
  }, []);

  const save = useCallback(
    async (draft: SurveyDraft) => {
      await saveDraft(draft);
      await reload();
    },
    [reload],
  );

  const remove = useCallback(
    async (clientUuid: string) => {
      await deleteDraft(clientUuid);
      await reload();
    },
    [reload],
  );

  /** Sends pending surveys one by one; surveys already received are recognised by the API (client_uuid). */
  const sendAll = useCallback(async (): Promise<SendOutcome> => {
    setSending(true);
    const outcome: SendOutcome = { sent: 0, sessionExpired: false, networkDown: false };
    for (const draft of drafts.filter((item) => item.sync.state !== "sent")) {
      try {
        const address = await sendSurvey(draft);
        await saveDraft({ ...draft, sync: { state: "sent", addressId: address.id } });
        outcome.sent += 1;
      } catch (failure) {
        if (failure instanceof HttpError && (failure.status === 401 || failure.status === 419)) {
          outcome.sessionExpired = true;
          break;
        }
        if (failure instanceof TypeError) {
          outcome.networkDown = true;
          break;
        }
        const details =
          failure instanceof HttpError ? Object.values(failure.fieldErrors).flat().join(" ") || failure.message : toError(failure).message;
        await saveDraft({ ...draft, sync: { state: "error", message: details } });
      }
    }
    await reload();
    setSending(false);
    return outcome;
  }, [drafts, reload]);

  const clearSent = useCallback(async () => {
    for (const draft of drafts.filter((item) => item.sync.state === "sent")) await deleteDraft(draft.client_uuid);
    await reload();
  }, [drafts, reload]);

  return { drafts, storageError, sending, save, remove, sendAll, clearSent };
}

/** Next house numbers to suggest after "12" or "12 bis": the following door on each side. */
export function suggestNextNumbers(previous: string): string[] {
  const match = /^(\d+)/.exec(previous.trim());
  if (!match) return [];
  const value = Number(match[1]);
  return [String(value + 1), String(value + 2)];
}
