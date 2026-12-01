import { useMemo } from "react";

import {
  DJIBOUTI_CITY_VIEW,
  DJIBOUTI_COUNTRY_EXTENT,
  VIEW_3D_PITCH,
  VIEW_TRANSITION_DURATION,
} from "@/config/map";

import { useMap, useMapController } from "./useMap";

export type ViewMode = "2d" | "3d";

/** Bearing applied when entering 3D from a north-up view, to reveal relief and volumes. */
const VIEW_3D_DEFAULT_BEARING = -20;

export interface MapNavigation {
  zoomIn: () => void;
  zoomOut: () => void;
  resetNorth: () => void;
  goToCity: () => void;
  goToCountry: () => void;
  setViewMode: (mode: ViewMode) => void;
}

/** Camera actions bound to the current map, or null while the map is not mounted. */
export function useMapNavigation(): MapNavigation | null {
  const { map } = useMap();
  const { updateSettings } = useMapController();

  return useMemo(() => {
    if (!map) return null;

    return {
      zoomIn: () => map.zoomIn(),
      zoomOut: () => map.zoomOut(),
      resetNorth: () => map.easeTo({ bearing: 0 }),
      goToCity: () => map.flyTo({ ...DJIBOUTI_CITY_VIEW, bearing: 0 }),
      goToCountry: () => map.fitBounds(DJIBOUTI_COUNTRY_EXTENT, { padding: 48, bearing: 0 }),
      setViewMode: (mode) => {
        if (mode === "3d") {
          updateSettings({ terrain: true, buildings3d: true });
          map.easeTo({
            pitch: VIEW_3D_PITCH,
            bearing: map.getBearing() === 0 ? VIEW_3D_DEFAULT_BEARING : map.getBearing(),
            duration: VIEW_TRANSITION_DURATION,
          });
        } else {
          map.easeTo({ pitch: 0, bearing: 0, duration: VIEW_TRANSITION_DURATION });
        }
      },
    };
  }, [map, updateSettings]);
}
