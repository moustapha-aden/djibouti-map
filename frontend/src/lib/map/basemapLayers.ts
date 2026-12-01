import type { LayerSpecification, SourceSpecification, StyleSpecification } from "@maplibre/maplibre-gl-style-spec";

import { satelliteProvider, VECTOR_SOURCE_ID } from "@/config/mapSources";
import type { BasemapId, SatelliteProviderId } from "@/types/map";

import { LAYER_IDS, SOURCE_IDS } from "./ids";

export interface BasemapLayers {
  sources: Record<string, SourceSpecification>;
  layers: LayerSpecification[];
}

/**
 * Line layers drawn over the imagery in hybrid mode: roads (incl. tunnels,
 * bridges, rail), administrative boundaries and airport runways.
 */
const HYBRID_LINE_SOURCE_LAYERS = new Set(["transportation", "boundary", "aeroway"]);

/** Label colours readable on imagery (light text, dark halo), as on usual satellite maps. */
const IMAGERY_LABEL_PAINT = {
  "text-color": "#ffffff",
  "text-halo-color": "rgba(0, 0, 0, 0.8)",
  "text-halo-width": 1.4,
  "text-halo-blur": 0.5,
} as const;

function sourceLayerOf(layer: LayerSpecification): string | undefined {
  return "source-layer" in layer ? layer["source-layer"] : undefined;
}

/** Building layers of the vector style are replaced by the application's own (see buildingLayers). */
function isVectorBuildingLayer(layer: LayerSpecification): boolean {
  return sourceLayerOf(layer) === "building";
}

/**
 * Text labels from OpenStreetMap: places and neighborhoods, street names,
 * points of interest, water bodies, airports. Road shields keep their own design.
 */
function isTextLabel(layer: LayerSpecification): layer is Extract<LayerSpecification, { type: "symbol" }> {
  return layer.type === "symbol" && Boolean(layer.layout?.["text-field"]) && !layer.id.includes("shield");
}

/** Keeps a label legible on imagery: the vector style is designed for a light background. */
function forImagery(layer: LayerSpecification): LayerSpecification {
  return isTextLabel(layer) ? { ...layer, paint: { ...layer.paint, ...IMAGERY_LABEL_PAINT } } : layer;
}

function satelliteSource(providerId: SatelliteProviderId): SourceSpecification {
  const provider = satelliteProvider(providerId);
  return {
    type: "raster",
    tiles: provider.tiles,
    tileSize: provider.tileSize,
    maxzoom: provider.maxzoom,
    attribution: provider.attribution,
  };
}

const SATELLITE_LAYERS: LayerSpecification[] = [
  { id: LAYER_IDS.background, type: "background", paint: { "background-color": "#0b1118" } },
  { id: LAYER_IDS.satellite, type: "raster", source: SOURCE_IDS.satellite },
];

/**
 * Sources and layers of a base map, derived from the OpenMapTiles vector style.
 * The imagery is always the bottom layer; vector layers are kept in the order of
 * the vector style, so labels stay above roads (and above the application overlays,
 * see composeMapStyle).
 *
 * - standard: complete OpenStreetMap map;
 * - satellite: imagery + labels (places, neighborhoods, streets, points of interest);
 * - hybrid: imagery + roads, boundaries and runways + every label.
 */
export function buildBasemapLayers(
  vectorStyle: StyleSpecification,
  basemap: BasemapId,
  imagery: SatelliteProviderId,
): BasemapLayers {
  const vectorLayers = vectorStyle.layers.filter((layer) => !isVectorBuildingLayer(layer));

  if (basemap === "standard") {
    return { sources: vectorStyle.sources, layers: vectorLayers };
  }

  const overlay = vectorLayers.filter((layer) => {
    if (basemap === "satellite") return isTextLabel(layer);
    const sourceLayer = sourceLayerOf(layer);
    return layer.type === "symbol" || (layer.type === "line" && sourceLayer !== undefined && HYBRID_LINE_SOURCE_LAYERS.has(sourceLayer));
  });

  return {
    // The vector source provides labels, roads and buildings over the imagery.
    sources: {
      [VECTOR_SOURCE_ID]: vectorStyle.sources[VECTOR_SOURCE_ID],
      [SOURCE_IDS.satellite]: satelliteSource(imagery),
    },
    layers: [...SATELLITE_LAYERS, ...overlay.map(forImagery)],
  };
}
