import type { LayerSpecification, SourceSpecification, StyleSpecification } from "@maplibre/maplibre-gl-style-spec";

import { SATELLITE_PROVIDER, VECTOR_SOURCE_ID } from "@/config/mapSources";
import type { BasemapId } from "@/types/map";

import { LAYER_IDS, SOURCE_IDS } from "./ids";

export interface BasemapLayers {
  sources: Record<string, SourceSpecification>;
  layers: LayerSpecification[];
}

/** Vector layers kept on top of the imagery in hybrid mode: roads, boundaries and place names. */
const HYBRID_SOURCE_LAYERS = new Set([
  "transportation",
  "transportation_name",
  "boundary",
  "place",
  "water_name",
  "aerodrome_label",
]);

function sourceLayerOf(layer: LayerSpecification): string | undefined {
  return "source-layer" in layer ? layer["source-layer"] : undefined;
}

/** Building layers of the vector style are replaced by the application's own (see buildingLayers). */
function isVectorBuildingLayer(layer: LayerSpecification): boolean {
  return sourceLayerOf(layer) === "building";
}

function satelliteSource(): SourceSpecification {
  return {
    type: "raster",
    tiles: SATELLITE_PROVIDER.tiles,
    tileSize: SATELLITE_PROVIDER.tileSize,
    maxzoom: SATELLITE_PROVIDER.maxzoom,
    attribution: SATELLITE_PROVIDER.attribution,
  };
}

const SATELLITE_LAYERS: LayerSpecification[] = [
  { id: LAYER_IDS.background, type: "background", paint: { "background-color": "#0b1118" } },
  { id: LAYER_IDS.satellite, type: "raster", source: SOURCE_IDS.satellite },
];

/** Sources and layers of a base map, derived from the OpenMapTiles vector style. */
export function buildBasemapLayers(vectorStyle: StyleSpecification, basemap: BasemapId): BasemapLayers {
  const vectorLayers = vectorStyle.layers.filter((layer) => !isVectorBuildingLayer(layer));
  const vectorSource = vectorStyle.sources[VECTOR_SOURCE_ID];

  switch (basemap) {
    case "standard":
      return { sources: vectorStyle.sources, layers: vectorLayers };

    case "satellite":
      return {
        // The vector source stays available for buildings.
        sources: { [VECTOR_SOURCE_ID]: vectorSource, [SOURCE_IDS.satellite]: satelliteSource() },
        layers: SATELLITE_LAYERS,
      };

    case "hybrid":
      return {
        sources: { [VECTOR_SOURCE_ID]: vectorSource, [SOURCE_IDS.satellite]: satelliteSource() },
        layers: [
          ...SATELLITE_LAYERS,
          ...vectorLayers.filter((layer) => {
            const sourceLayer = sourceLayerOf(layer);
            return sourceLayer !== undefined && HYBRID_SOURCE_LAYERS.has(sourceLayer) && layer.type !== "fill";
          }),
        ],
      };
  }
}
