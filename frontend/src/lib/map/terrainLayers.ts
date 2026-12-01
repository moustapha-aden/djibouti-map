import type {
  LayerSpecification,
  RasterDEMSourceSpecification,
  SkySpecification,
  SourceSpecification,
  TerrainSpecification,
} from "@maplibre/maplibre-gl-style-spec";

import { TERRAIN_EXAGGERATION } from "@/config/map";
import { TERRAIN_DEM } from "@/config/mapSources";

import { LAYER_IDS, SOURCE_IDS } from "./ids";

function demSource(attribution?: string): RasterDEMSourceSpecification {
  return {
    type: "raster-dem",
    tiles: TERRAIN_DEM.tiles,
    encoding: TERRAIN_DEM.encoding,
    tileSize: TERRAIN_DEM.tileSize,
    maxzoom: TERRAIN_DEM.maxzoom,
    ...(attribution ? { attribution } : {}),
  };
}

/**
 * Terrain and hillshade use two distinct sources of the same DEM, as recommended
 * by MapLibre: sharing one source degrades the hillshade rendering.
 * The attribution is declared once to avoid a duplicated credit.
 */
export function terrainSources(): Record<string, SourceSpecification> {
  return {
    [SOURCE_IDS.terrainDem]: demSource(TERRAIN_DEM.attribution),
    [SOURCE_IDS.hillshadeDem]: demSource(),
  };
}

export const HILLSHADE_LAYER: LayerSpecification = {
  id: LAYER_IDS.hillshade,
  type: "hillshade",
  source: SOURCE_IDS.hillshadeDem,
  paint: {
    "hillshade-exaggeration": 0.35,
    "hillshade-shadow-color": "#473b24",
    "hillshade-highlight-color": "#ffffff",
  },
};

export function terrainSpecification(exaggeration: number): TerrainSpecification {
  const clamped = Math.min(TERRAIN_EXAGGERATION.max, Math.max(TERRAIN_EXAGGERATION.min, exaggeration));
  return { source: SOURCE_IDS.terrainDem, exaggeration: clamped };
}

/** Sky and horizon haze, visible when the camera is tilted. */
export const SKY: SkySpecification = {
  "sky-color": "#7fb6e3",
  "horizon-color": "#dcebf5",
  "fog-color": "#e8eef2",
  "sky-horizon-blend": 0.6,
  "horizon-fog-blend": 0.6,
  "fog-ground-blend": 0.8,
};
