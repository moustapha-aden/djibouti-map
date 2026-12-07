import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import { LngLatBounds, type GeoJSONSource, type Map as MapLibreMap } from "maplibre-gl";
import { useEffect } from "react";

import type { ModerationItem } from "@/types/contest";
import type { AreaGeometry, Position } from "@/types/geography";

import { useMap } from "./useMap";

/** Kept by MapView when the base map changes (prefix "dm-contest"). */
const SOURCE = "dm-contest-moderation";

const LAYERS = [
  { id: "dm-contest-moderation-commune-fill", type: "fill", source: SOURCE, filter: ["!=", ["geometry-type"], "Point"], paint: { "fill-color": "#12ad2b", "fill-opacity": 0.08 } },
  { id: "dm-contest-moderation-commune-line", type: "line", source: SOURCE, filter: ["!=", ["geometry-type"], "Point"], paint: { "line-color": "#12ad2b", "line-width": 2.5 } },
  {
    id: "dm-contest-moderation-point",
    type: "circle",
    source: SOURCE,
    filter: ["==", ["geometry-type"], "Point"],
    paint: { "circle-radius": 8, "circle-color": "#d7141a", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 },
  },
] as LayerSpecification[];

type Collection = { type: "FeatureCollection"; features: { type: "Feature"; properties: Record<string, never>; geometry: unknown }[] };

function collectionOf(item: ModerationItem | null): Collection {
  const features: Collection["features"] = [];
  if (item?.geometry?.commune) features.push({ type: "Feature", properties: {}, geometry: item.geometry.commune });
  if (item?.geometry?.point) features.push({ type: "Feature", properties: {}, geometry: item.geometry.point });
  return { type: "FeatureCollection", features };
}

function positionsOf(geometry: AreaGeometry): Position[] {
  return geometry.type === "Polygon" ? geometry.coordinates.flat() : geometry.coordinates.flat(2);
}

function removeAll(map: MapLibreMap) {
  LAYERS.forEach((layer) => map.getLayer(layer.id) && map.removeLayer(layer.id));
  if (map.getSource(SOURCE)) map.removeSource(SOURCE);
}

/**
 * Moderation panel: the commune of the photo (outline of the map, green) and the place of the
 * shot (red point). The view centres on the shot (a commune can be large), or frames the commune
 * when there is no point. Removed when the panel closes.
 */
export function useModerationMapLayers(item: ModerationItem | null) {
  const { map } = useMap();

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      const data = collectionOf(item);
      const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
      if (source) source.setData(data as never);
      else map.addSource(SOURCE, { type: "geojson", data: data as never });
      LAYERS.forEach((layer) => {
        if (!map.getLayer(layer.id)) map.addLayer(layer);
      });

      if (item?.geometry?.point) {
        map.easeTo({ center: item.geometry.point.coordinates, zoom: Math.max(map.getZoom(), 16) });
      } else if (item?.geometry?.commune) {
        const bounds = new LngLatBounds();
        positionsOf(item.geometry.commune).forEach((point) => bounds.extend(point));
        if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 16 });
      }
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
    return () => {
      map.off("idle", apply);
    };
  }, [map, item]);

  useEffect(() => {
    if (!map) return;
    return () => {
      if (map.getStyle()) removeAll(map);
    };
  }, [map]);
}
