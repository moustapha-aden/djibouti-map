import type { Map as MapLibreMap } from "maplibre-gl";
import { createContext, useContext, type Dispatch, type SetStateAction } from "react";

import type { MapDisplaySettings, MapLoadState } from "@/types/map";

export interface MapStateValue {
  /** MapLibre instance, null until MapView has mounted. */
  map: MapLibreMap | null;
  loadState: MapLoadState;
  /** Changes on retry to remount MapView. */
  mapKey: number;
  settings: MapDisplaySettings;
}

export interface MapControllerValue {
  setMap: Dispatch<SetStateAction<MapLibreMap | null>>;
  setLoadState: Dispatch<SetStateAction<MapLoadState>>;
  retry: () => void;
  updateSettings: (changes: Partial<MapDisplaySettings>) => void;
}

export const MapStateContext = createContext<MapStateValue | null>(null);
export const MapControllerContext = createContext<MapControllerValue | null>(null);

/** Read access to the map instance, its load state and display settings. */
export function useMap(): MapStateValue {
  const value = useContext(MapStateContext);
  if (!value) throw new Error("useMap must be used inside <MapProvider>.");
  return value;
}

/** Write access: map lifecycle (MapView) and display settings (controls). */
export function useMapController(): MapControllerValue {
  const value = useContext(MapControllerContext);
  if (!value) throw new Error("useMapController must be used inside <MapProvider>.");
  return value;
}
