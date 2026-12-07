"use client";

import { useEffect, useState } from "react";

import { isAbortError, toError } from "@/lib/http";
import { CONTEST_OFFLINE_TERRITORY_KEY, readContestCache, writeContestCache } from "@/lib/offline/contestQueue";
import { getMyTerritory } from "@/services/contestService";
import type { ContestTerritory } from "@/types/contest";

export type TerritoryState = { status: "loading" } | { status: "ready"; data: ContestTerritory } | { status: "error"; message: string };

/**
 * Commune, neighbourhoods and excluded zones of the participant: from the API when online (then kept on the
 * phone), from the phone's copy when offline.
 */
export function useContestTerritory(userId: number | null, offline: boolean): TerritoryState {
  const [territory, setTerritory] = useState<TerritoryState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const fromCache = () =>
      readContestCache<{ user_id: number; territory: ContestTerritory } | null>(CONTEST_OFFLINE_TERRITORY_KEY).then(
        (cached) => {
          if (controller.signal.aborted) return;
          if (cached && cached.user_id === userId) setTerritory({ status: "ready", data: cached.territory });
          else setTerritory({ status: "error", message: "Pas de connexion : ouvre cette page une première fois avec du réseau pour garder ta commune sur le téléphone." });
        },
        () => !controller.signal.aborted && setTerritory({ status: "error", message: "Pas de connexion et stockage local indisponible." }),
      );
    if (offline) {
      void fromCache();
    } else {
      getMyTerritory(controller.signal).then(
        (result) => {
          setTerritory({ status: "ready", data: result });
          if (userId !== null) writeContestCache(CONTEST_OFFLINE_TERRITORY_KEY, { user_id: userId, territory: result }).catch(() => undefined);
        },
        (failure: unknown) => {
          if (isAbortError(failure)) return;
          if (failure instanceof TypeError) void fromCache();
          else setTerritory({ status: "error", message: toError(failure).message });
        },
      );
    }
    return () => controller.abort();
  }, [offline, userId]);

  return territory;
}
