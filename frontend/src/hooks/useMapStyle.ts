import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import { useMemo } from "react";

import { composeMapStyle } from "@/lib/map/composeMapStyle";
import { loadVectorStyle } from "@/services/vectorStyleService";

import { useAsync } from "./useAsync";
import { useGeography } from "./useGeography";
import { useMap } from "./useMap";

/**
 * Complete MapLibre style for the current display settings and geography.
 * The vector base style is fetched once; every change only recomposes it locally.
 */
export function useMapStyle() {
  const { settings } = useMap();
  const { selection, selectedFacilityId, dataVersion } = useGeography();
  const { state: vectorStyle, reload } = useAsync(loadVectorStyle);

  const style = useMemo<StyleSpecification | null>(
    () =>
      vectorStyle.status === "success"
        ? composeMapStyle(
            vectorStyle.data,
            settings,
            { dataVersion, visibleLevels: settings.geoLayers, selection },
            { dataVersion, selectedId: selectedFacilityId },
          )
        : null,
    [vectorStyle, settings, dataVersion, selection, selectedFacilityId],
  );

  return {
    style,
    error: vectorStyle.status === "error" ? vectorStyle.error : null,
    reload,
  };
}
