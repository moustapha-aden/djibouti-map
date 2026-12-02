import type { LayerSpecification, SourceSpecification } from "@maplibre/maplibre-gl-style-spec";

import { GEO_LEVELS } from "@/config/geography";
import { geojsonUrl } from "@/services/geographyService";
import type { AreaSelection, GeoLevel } from "@/types/geography";

export interface GeographyOverlay {
  /** Data version: a new value makes MapLibre reload the GeoJSON after a change. */
  dataVersion: number;
  visibleLevels: Record<GeoLevel, boolean>;
  selection: AreaSelection | null;
}

/** Drawing order: regions at the bottom, neighborhoods on top. */
const DRAW_ORDER: readonly GeoLevel[] = ["region", "district", "neighborhood"];

const PREFIX = "dm-geo-";

export const geographySourceId = (level: GeoLevel) => `${PREFIX}${level}`;
export const geographyFillLayerId = (level: GeoLevel) => `${PREFIX}${level}-fill`;
/** Areas known only by their position (no boundary yet): a dot with the name. */
export const geographyPointLayerId = (level: GeoLevel) => `${PREFIX}${level}-point`;
export const isGeographySource = (sourceId: string) => sourceId.startsWith(PREFIX);

const LINE_STYLE: Record<GeoLevel, { width: number; dash?: number[] }> = {
  region: { width: 2.5 },
  district: { width: 1.8, dash: [3, 2] },
  neighborhood: { width: 1.2 },
};

/** Administrative polygons served by the Laravel API as GeoJSON (WGS 84). */
export function geographySources(overlay: GeographyOverlay): Record<string, SourceSpecification> {
  return Object.fromEntries(
    DRAW_ORDER.filter((level) => overlay.visibleLevels[level]).map((level) => [
      geographySourceId(level),
      {
        type: "geojson",
        data: geojsonUrl(level, overlay.dataVersion),
        promoteId: "id",
        attribution:
          "Limites administratives (statut « importée », approximatives) : régions Natural Earth ; communes : districts FEWS NET / OCHA 2020, CC BY 3.0 IGO — via geoBoundaries",
      } satisfies SourceSpecification,
    ]),
  );
}

export function geographyLayers(overlay: GeographyOverlay): LayerSpecification[] {
  return DRAW_ORDER.filter((level) => overlay.visibleLevels[level]).flatMap((level): LayerSpecification[] => {
    const { color } = GEO_LEVELS[level];
    const source = geographySourceId(level);
    const line = LINE_STYLE[level];
    const selectedId = overlay.selection?.level === level ? overlay.selection.id : -1;

    return [
      {
        id: geographyFillLayerId(level),
        type: "fill",
        source,
        paint: {
          "fill-color": color,
          "fill-opacity": ["case", ["==", ["get", "id"], selectedId], 0.28, 0.08],
        },
      },
      {
        id: `${PREFIX}${level}-line`,
        type: "line",
        source,
        layout: { "line-join": "round" },
        paint: {
          "line-color": color,
          "line-width": line.width,
          ...(line.dash ? { "line-dasharray": line.dash } : {}),
        },
      },
      {
        id: geographyPointLayerId(level),
        type: "circle",
        source,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-radius": ["case", ["==", ["get", "id"], selectedId], 8, 5],
          "circle-color": color,
          "circle-opacity": 0.85,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": ["case", ["==", ["get", "id"], selectedId], 3, 1.5],
        },
      },
      {
        id: `${PREFIX}${level}-point-label`,
        type: "symbol",
        source,
        minzoom: 13,
        filter: ["==", ["geometry-type"], "Point"],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.1],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: { "text-color": color, "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
      },
      {
        id: `${PREFIX}${level}-selected`,
        type: "line",
        source,
        filter: ["==", ["get", "id"], selectedId],
        layout: { "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": line.width + 2.5 },
      },
    ];
  });
}
