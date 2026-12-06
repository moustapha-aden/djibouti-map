import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { LngLatBounds } from "maplibre-gl";
import { useEffect } from "react";

import type { ContestFeatureCollection } from "@/types/contest";
import type { AreaGeometry, Position } from "@/types/geography";

import { useMap } from "./useMap";

/** Kept by MapView when the base map changes (prefix "dm-contest"). */
const SECTOR_SOURCE = "dm-contest-sectors";
const ZONE_SOURCE = "dm-contest-zones";
const SELECTED_LAYER = "dm-contest-sectors-selected";

const EMPTY: ContestFeatureCollection = { type: "FeatureCollection", features: [] };

/** Sector colour by status: draft (blue), waiting for the commune (amber), published (green). */
export const SECTOR_STATUS_COLORS = { draft: "#3b82f6", pending_commune: "#f59e0b", published: "#12ad2b" } as const;
export const EXCLUDED_ZONE_COLOR = "#d7141a";

const statusColor: unknown = [
  "match",
  ["get", "status"],
  "published",
  SECTOR_STATUS_COLORS.published,
  "pending_commune",
  SECTOR_STATUS_COLORS.pending_commune,
  SECTOR_STATUS_COLORS.draft,
];

const LAYERS = [
  { id: "dm-contest-zones-fill", type: "fill", source: ZONE_SOURCE, paint: { "fill-color": EXCLUDED_ZONE_COLOR, "fill-opacity": 0.22 } },
  { id: "dm-contest-zones-line", type: "line", source: ZONE_SOURCE, paint: { "line-color": EXCLUDED_ZONE_COLOR, "line-width": 2, "line-dasharray": [2, 1.5] } },
  { id: "dm-contest-sectors-fill", type: "fill", source: SECTOR_SOURCE, paint: { "fill-color": statusColor, "fill-opacity": 0.16 } },
  { id: "dm-contest-sectors-line", type: "line", source: SECTOR_SOURCE, paint: { "line-color": statusColor, "line-width": 2 } },
  {
    id: SELECTED_LAYER,
    type: "line",
    source: SECTOR_SOURCE,
    filter: ["==", ["get", "id"], -1],
    paint: { "line-color": "#ffffff", "line-width": 4.5 },
  },
  {
    id: "dm-contest-sectors-labels",
    type: "symbol",
    source: SECTOR_SOURCE,
    minzoom: 12,
    layout: { "text-field": ["get", "code"], "text-font": ["Noto Sans Bold"], "text-size": 12 },
    paint: { "text-color": "#ffffff", "text-halo-color": "rgba(0, 0, 0, 0.85)", "text-halo-width": 1.6 },
  },
] as LayerSpecification[];

function setSourceData(map: MapLibreMap, id: string, data: ContestFeatureCollection) {
  const source = map.getSource(id) as GeoJSONSource | undefined;
  if (source) source.setData(data as never);
  else map.addSource(id, { type: "geojson", data: data as never });
}

function ensureLayers(map: MapLibreMap) {
  LAYERS.forEach((layer) => {
    if (!map.getLayer(layer.id)) map.addLayer(layer);
  });
}

function removeAll(map: MapLibreMap) {
  LAYERS.forEach((layer) => map.getLayer(layer.id) && map.removeLayer(layer.id));
  [SECTOR_SOURCE, ZONE_SOURCE].forEach((id) => map.getSource(id) && map.removeSource(id));
}

/**
 * Shows the contest sectors and excluded zones on the map while a contest panel is open.
 * The data is fetched by the panel (with the session cookie: drafts are staff only) and pushed here.
 */
export function useContestTerritoryLayers(sectors: ContestFeatureCollection | null, zones: ContestFeatureCollection | null, selectedId: number | null) {
  const { map } = useMap();

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      setSourceData(map, ZONE_SOURCE, zones ?? EMPTY);
      setSourceData(map, SECTOR_SOURCE, sectors ?? EMPTY);
      ensureLayers(map);
      map.setFilter(SELECTED_LAYER, ["==", ["get", "id"], selectedId ?? -1]);
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
    return () => {
      map.off("idle", apply);
    };
  }, [map, sectors, zones, selectedId]);

  // Closing the panel removes the layers.
  useEffect(() => {
    if (!map) return;
    return () => {
      if (map.getStyle()) removeAll(map);
    };
  }, [map]);
}

function positionsOf(geometry: AreaGeometry): Position[] {
  return geometry.type === "Polygon" ? geometry.coordinates.flat() : geometry.coordinates.flat(2);
}

/** Frames a sector or a zone on the map. */
export function fitGeometry(map: MapLibreMap | null, geometry: AreaGeometry | null | undefined) {
  if (!map || !geometry) return;
  const bounds = positionsOf(geometry).reduce((box, point) => box.extend(point), new LngLatBounds());
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 17 });
}
