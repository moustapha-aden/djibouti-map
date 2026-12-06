"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface BestPosition {
  longitude: number;
  latitude: number;
  accuracy: number;
  /** Time of the fix (ms since epoch). */
  timestamp: number;
}

export type PositionState =
  | { status: "searching"; best: BestPosition | null }
  | { status: "ready"; best: BestPosition }
  | { status: "error"; message: string; best: BestPosition | null };

const WATCH_MS = 15_000;
/** Good enough to stop early. */
const TARGET_ACCURACY_M = 10;

function errorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) return "La localisation est refusée : autorise-la dans les réglages du navigateur pour photographier.";
  if (error.code === error.TIMEOUT) return "Position introuvable pour le moment. Mets-toi à découvert et réessaie.";
  return "La position GPS n'est pas disponible sur cet appareil.";
}

/**
 * Watches the GPS for up to 15 seconds and keeps the most precise fix (stops earlier below
 * 10 m). `restart()` starts a new measure, e.g. just before a new shot.
 */
export function useBestPosition(): { position: PositionState; restart: () => void } {
  const [position, setPosition] = useState<PositionState>({ status: "searching", best: null });
  const [round, setRound] = useState(0);
  const bestRef = useRef<BestPosition | null>(null);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      queueMicrotask(() => setPosition({ status: "error", message: "Cet appareil ne donne pas sa position.", best: null }));
      return;
    }
    bestRef.current = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      navigator.geolocation.clearWatch(watchId);
      window.clearTimeout(timer);
      const best = bestRef.current;
      setPosition(best ? { status: "ready", best } : { status: "error", message: "Position introuvable pour le moment. Mets-toi à découvert et réessaie.", best: null });
    };
    const watchId = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        const fix: BestPosition = { longitude: coords.longitude, latitude: coords.latitude, accuracy: coords.accuracy, timestamp };
        if (!bestRef.current || fix.accuracy <= bestRef.current.accuracy) bestRef.current = fix;
        setPosition({ status: "searching", best: bestRef.current });
        if (fix.accuracy <= TARGET_ACCURACY_M) finish();
      },
      (error) => {
        if (finished) return;
        finished = true;
        navigator.geolocation.clearWatch(watchId);
        window.clearTimeout(timer);
        setPosition({ status: "error", message: errorMessage(error), best: bestRef.current });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: WATCH_MS },
    );
    const timer = window.setTimeout(finish, WATCH_MS);
    return () => {
      finished = true;
      navigator.geolocation.clearWatch(watchId);
      window.clearTimeout(timer);
    };
  }, [round]);

  const restart = useCallback(() => {
    setPosition({ status: "searching", best: null });
    setRound((value) => value + 1);
  }, []);

  return { position, restart };
}
