import type { ExpressionSpecification, LayerSpecification } from "@maplibre/maplibre-gl-style-spec";

import { VECTOR_SOURCE_ID } from "@/config/mapSources";

import { LAYER_IDS } from "./ids";

/**
 * OpenMapTiles computes render_height = ceil(COALESCE(height, levels × 3.66, 5)):
 * 5 m is the default when OpenStreetMap has neither `height` nor `building:levels`.
 * Those buildings are treated as "height unknown" and never extruded, so no
 * height is ever invented (a building really tagged 5 m is shown flat too).
 */
export const OPENMAPTILES_DEFAULT_HEIGHT = 5;

const HAS_DOCUMENTED_HEIGHT: ExpressionSpecification = [
  "all",
  ["has", "render_height"],
  ["!=", ["get", "render_height"], OPENMAPTILES_DEFAULT_HEIGHT],
  ["!=", ["get", "hide_3d"], true],
];

const HAS_UNKNOWN_HEIGHT: ExpressionSpecification = ["!", HAS_DOCUMENTED_HEIGHT];

export type BuildingTheme = "map" | "imagery";

/** Legend colours, shared with the UI. */
export const BUILDING_COLORS = {
  documented: "#e0a63a",
  unknownOnMap: "#d9d0c3",
  unknownOnImagery: "#ffffff",
} as const;

/**
 * Footprints for every building, plus 3D extrusions for documented heights only.
 * Inserted below the labels of the base map.
 */
export function buildingLayers({ extrude, theme }: { extrude: boolean; theme: BuildingTheme }): LayerSpecification[] {
  const footprints: LayerSpecification = {
    id: LAYER_IDS.buildingFootprints,
    type: "fill",
    source: VECTOR_SOURCE_ID,
    "source-layer": "building",
    minzoom: 13,
    // When extruding, documented buildings are drawn by the 3D layer instead.
    ...(extrude ? { filter: HAS_UNKNOWN_HEIGHT } : {}),
    paint:
      theme === "map"
        ? {
            "fill-color": BUILDING_COLORS.unknownOnMap,
            "fill-outline-color": "#bfb4a5",
          }
        : {
            "fill-color": BUILDING_COLORS.unknownOnImagery,
            "fill-opacity": 0.12,
            "fill-outline-color": "rgba(255,255,255,0.55)",
          },
  };

  if (!extrude) return [footprints];

  const extrusions: LayerSpecification = {
    id: LAYER_IDS.buildings3d,
    type: "fill-extrusion",
    source: VECTOR_SOURCE_ID,
    "source-layer": "building",
    minzoom: 14,
    filter: HAS_DOCUMENTED_HEIGHT,
    paint: {
      "fill-extrusion-color": BUILDING_COLORS.documented,
      "fill-extrusion-height": ["get", "render_height"],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.9,
      "fill-extrusion-vertical-gradient": true,
    },
  };

  return [footprints, extrusions];
}
