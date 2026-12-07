import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { LngLatBounds } from "maplibre-gl";
import { useEffect } from "react";

import type { ContestCommuneCollection, ContestFeatureCollection } from "@/types/contest";
import type { AreaGeometry, Position } from "@/types/geography";

import { useMap } from "./useMap";

/** Kept by MapView when the base map changes (prefix "dm-contest"). */
const COMMUNE_SOURCE = "dm-contest-communes";
const ZONE_SOURCE = "dm-contest-zones";
const SELECTED_LAYER = "dm-contest-communes-selected";

const EMPTY: ContestFeatureCollection = { type: "FeatureCollection", features: [] };

/** Commune colour: open to the contest (green) or closed (grey). */
export const COMMUNE_COLORS = { open: "#12ad2b", closed: "#9ca3af" } as const;
export const EXCLUDED_ZONE_COLOR = "#d7141a";

const openColor: unknown = ["case", ["get", "is_open"], COMMUNE_COLORS.open, COMMUNE_COLORS.closed];

const LAYERS = [
  { id: "dm-contest-communes-fill", type: "fill", source: COMMUNE_SOURCE, paint: { "fill-color": openColor, "fill-opacity": 0.12 } },
  { id: "dm-contest-communes-line", type: "line", source: COMMUNE_SOURCE, paint: { "line-color": openColor, "line-width": 2 } },
  { id: "dm-contest-zones-fill", type: "fill", source: ZONE_SOURCE, paint: { "fill-color": EXCLUDED_ZONE_COLOR, "fill-opacity": 0.22 } },
  { id: "dm-contest-zones-line", type: "line", source: ZONE_SOURCE, paint: { "line-color": EXCLUDED_ZONE_COLOR, "line-width": 2, "line-dasharray": [2, 1.5] } },
  {
    id: SELECTED_LAYER,
    type: "line",
    source: COMMUNE_SOURCE,
    filter: ["==", ["get", "district_id"], -1],
    paint: { "line-color": "#ffffff", "line-width": 4.5 },
  },
  {
    id: "dm-contest-communes-labels",
    type: "symbol",
    source: COMMUNE_SOURCE,
    minzoom: 10,
    layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12 },
    paint: { "text-color": "#ffffff", "text-halo-color": "rgba(0, 0, 0, 0.85)", "text-halo-width": 1.6 },
  },
] as LayerSpecification[];

function setSourceData(map: MapLibreMap, id: string, data: ContestFeatureCollection | ContestCommuneCollection) {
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
  [COMMUNE_SOURCE, ZONE_SOURCE].forEach((id) => map.getSource(id) && map.removeSource(id));
}

/**
 * Shows the contest communes (outlines of the map) and excluded zones while a contest panel is
 * open. The data is fetched by the panel (with the session cookie: closed communes and zones are
 * staff only) and pushed here. `selectedId` is a district id.
 */
export function useContestTerritoryLayers(communes: ContestCommuneCollection | null, zones: ContestFeatureCollection | null, selectedId: number | null) {
  const { map } = useMap();

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      setSourceData(map, ZONE_SOURCE, zones ?? EMPTY);
      setSourceData(map, COMMUNE_SOURCE, communes ? { ...communes, features: communes.features.filter((feature) => feature.geometry !== null) } : EMPTY);
      ensureLayers(map);
      map.setFilter(SELECTED_LAYER, ["==", ["get", "district_id"], selectedId ?? -1]);
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
    return () => {
      map.off("idle", apply);
    };
  }, [map, communes, zones, selectedId]);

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

/** Frames a commune or a zone on the map. */
export function fitGeometry(map: MapLibreMap | null, geometry: AreaGeometry | null | undefined) {
  if (!map || !geometry) return;
  const bounds = positionsOf(geometry).reduce((box, point) => box.extend(point), new LngLatBounds());
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 17 });
}
