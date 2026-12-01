import type { ExpressionSpecification, LayerSpecification, SourceSpecification } from "@maplibre/maplibre-gl-style-spec";

import { FACILITY_CATEGORIES, FACILITY_CATEGORY_IDS } from "@/config/infrastructure";
import { facilitiesGeojsonUrl } from "@/services/infrastructureService";
import type { FacilityCategory } from "@/types/infrastructure";

export interface FacilityOverlay {
  /** Data version: a new value makes MapLibre reload the GeoJSON after a change. */
  dataVersion: number;
  visible: boolean;
  categories: Record<FacilityCategory, boolean>;
  selectedId: number | null;
  /** Labels are drawn light on imagery, dark on the standard map. */
  onImagery: boolean;
}

export const FACILITY_SOURCE_ID = "dm-facilities";
export const FACILITY_POINT_LAYER_ID = "dm-facilities-points";

const CATEGORY_COLOR: ExpressionSpecification = [
  "match",
  ["get", "category"],
  ...FACILITY_CATEGORY_IDS.flatMap((id) => [id, FACILITY_CATEGORIES[id].color]),
  "#94a3b8",
] as unknown as ExpressionSpecification;

export function facilitySources(overlay: FacilityOverlay): Record<string, SourceSpecification> {
  if (!overlay.visible) return {};

  return {
    [FACILITY_SOURCE_ID]: {
      type: "geojson",
      data: facilitiesGeojsonUrl(overlay.dataVersion),
      promoteId: "id",
      attribution: "Équipements : base Djibouti Map — données importées © OpenStreetMap contributors (ODbL)",
    },
  };
}

/**
 * Points coloured by category, a halo on the selected facility, and names from zoom 15.
 * Drawn on top of every other layer so they stay clickable.
 */
export function facilityLayers(overlay: FacilityOverlay): LayerSpecification[] {
  if (!overlay.visible) return [];

  const enabled = FACILITY_CATEGORY_IDS.filter((id) => overlay.categories[id]);
  const categoryFilter: ExpressionSpecification = ["in", ["get", "category"], ["literal", enabled]];
  const selectedId = overlay.selectedId ?? -1;

  return [
    {
      id: "dm-facilities-selected",
      type: "circle",
      source: FACILITY_SOURCE_ID,
      filter: ["all", categoryFilter, ["==", ["get", "id"], selectedId]],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 8, 17, 15],
        "circle-color": "rgba(255, 255, 255, 0.35)",
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2,
      },
    },
    {
      id: FACILITY_POINT_LAYER_ID,
      type: "circle",
      source: FACILITY_SOURCE_ID,
      filter: categoryFilter,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 2.5, 12, 4, 17, 8],
        "circle-color": CATEGORY_COLOR,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 8, 0.5, 14, 1.5],
      },
    },
    {
      id: "dm-facilities-labels",
      type: "symbol",
      source: FACILITY_SOURCE_ID,
      minzoom: 15,
      filter: ["all", categoryFilter, ["has", "name"]],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-offset": [0, 0.9],
        "text-anchor": "top",
        "text-max-width": 9,
        "text-optional": true,
      },
      paint: overlay.onImagery
        ? { "text-color": "#ffffff", "text-halo-color": "rgba(0, 0, 0, 0.85)", "text-halo-width": 1.4 }
        : { "text-color": CATEGORY_COLOR, "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
    },
  ];
}
