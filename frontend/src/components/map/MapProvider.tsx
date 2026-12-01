"use client";

import type { Map as MapLibreMap } from "maplibre-gl";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { DEFAULT_MAP_SETTINGS } from "@/config/map";
import { MapControllerContext, MapStateContext } from "@/hooks/useMap";
import type { MapDisplaySettings, MapLoadState } from "@/types/map";

/**
 * Shares the single MapLibre instance and its display settings with the
 * toolbar, header and future geographic layers, without re-creating the map.
 */
export function MapProvider({ children }: { children: ReactNode }) {
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [loadState, setLoadState] = useState<MapLoadState>({ status: "loading" });
  const [mapKey, setMapKey] = useState(0);
  const [settings, setSettings] = useState<MapDisplaySettings>(DEFAULT_MAP_SETTINGS);

  const retry = useCallback(() => {
    setLoadState({ status: "loading" });
    setMapKey((key) => key + 1);
  }, []);

  const updateSettings = useCallback((changes: Partial<MapDisplaySettings>) => {
    setSettings((current) => ({ ...current, ...changes }));
  }, []);

  const state = useMemo(() => ({ map, loadState, mapKey, settings }), [map, loadState, mapKey, settings]);
  const controller = useMemo(() => ({ setMap, setLoadState, retry, updateSettings }), [retry, updateSettings]);

  return (
    <MapControllerContext.Provider value={controller}>
      <MapStateContext.Provider value={state}>{children}</MapStateContext.Provider>
    </MapControllerContext.Provider>
  );
}
