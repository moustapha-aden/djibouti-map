import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import { LngLatBounds, type GeoJSONSource, type Map as MapLibreMap } from "maplibre-gl";
import { useEffect } from "react";

import type { ModerationItem } from "@/types/contest";

import { useMap } from "./useMap";

/** Kept by MapView when the base map changes (prefix "dm-contest"). */
const SOURCE = "dm-contest-moderation";

const LAYERS = [
  { id: "dm-contest-moderation-sector-fill", type: "fill", source: SOURCE, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#12ad2b", "fill-opacity": 0.12 } },
  { id: "dm-contest-moderation-sector-line", type: "line", source: SOURCE, filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": "#12ad2b", "line-width": 2.5 } },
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
  if (item?.geometry?.sector) features.push({ type: "Feature", properties: {}, geometry: item.geometry.sector });
  if (item?.geometry?.point) features.push({ type: "Feature", properties: {}, geometry: item.geometry.point });
  return { type: "FeatureCollection", features };
}

function removeAll(map: MapLibreMap) {
  LAYERS.forEach((layer) => map.getLayer(layer.id) && map.removeLayer(layer.id));
  if (map.getSource(SOURCE)) map.removeSource(SOURCE);
}

/**
 * Moderation panel: the sector version the photo was checked against (green) and the place of
 * the shot (red point), framed on the main map. Removed when the panel closes.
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

      const bounds = new LngLatBounds();
      item?.geometry?.sector?.coordinates.flat().forEach((point) => bounds.extend(point));
      if (item?.geometry?.point) bounds.extend(item.geometry.point.coordinates);
      if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 18 });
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
