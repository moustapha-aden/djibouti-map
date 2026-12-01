import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import { useMemo } from "react";

import { composeMapStyle } from "@/lib/map/composeMapStyle";
import { loadVectorStyle } from "@/services/vectorStyleService";

import { useAsync } from "./useAsync";
import { useMap } from "./useMap";

/**
 * Complete MapLibre style for the current display settings. The vector base
 * style is fetched once; every settings change only recomposes it locally.
 */
export function useMapStyle() {
  const { settings } = useMap();
  const { state: vectorStyle, reload } = useAsync(loadVectorStyle);

  const style = useMemo<StyleSpecification | null>(
    () => (vectorStyle.status === "success" ? composeMapStyle(vectorStyle.data, settings) : null),
    [vectorStyle, settings],
  );

  return {
    style,
    error: vectorStyle.status === "error" ? vectorStyle.error : null,
    reload,
  };
}
