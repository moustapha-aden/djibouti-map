import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import { LngLatBounds, type GeoJSONSource, type Map as MapLibreMap, type MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useRef } from "react";

import type { JuryPhoto } from "@/types/contest";

import { useMap } from "./useMap";

/** Kept by MapView when the base map changes (prefix "dm-contest"). */
const SOURCE = "dm-contest-jury";
const POINTS = "dm-contest-jury-points";
const SELECTED = "dm-contest-jury-selected";

const LAYERS = [
  {
    id: SELECTED,
    type: "circle",
    source: SOURCE,
    filter: ["==", ["get", "id"], -1],
    paint: { "circle-radius": 14, "circle-color": "rgba(255, 255, 255, 0.35)", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 },
  },
  {
    id: POINTS,
    type: "circle",
    source: SOURCE,
    paint: {
      "circle-radius": 7,
      "circle-color": ["case", ["get", "scored"], "#12ad2b", "#f59e0b"],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  },
] as LayerSpecification[];

function removeAll(map: MapLibreMap) {
  LAYERS.forEach((layer) => map.getLayer(layer.id) && map.removeLayer(layer.id));
  if (map.getSource(SOURCE)) map.removeSource(SOURCE);
}

/**
 * Jury panel: one point per photo (green = scored by me, amber = to score). A click on a point
 * selects the photo. The photos are framed once when the list arrives.
 */
export function useJuryMapLayers(photos: JuryPhoto[], selectedId: number | null, onSelect: (id: number) => void) {
  const { map } = useMap();
  const onSelectRef = useRef(onSelect);
  const framedRef = useRef(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      const data = {
        type: "FeatureCollection",
        features: photos
          .filter((photo) => photo.position)
          .map((photo) => ({ type: "Feature", properties: { id: photo.id, scored: photo.my_score !== null }, geometry: { type: "Point", coordinates: photo.position } })),
      };
      const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
      if (source) source.setData(data as never);
      else map.addSource(SOURCE, { type: "geojson", data: data as never });
      LAYERS.forEach((layer) => {
        if (!map.getLayer(layer.id)) map.addLayer(layer);
      });
      if (!framedRef.current && photos.length > 0) {
        const bounds = new LngLatBounds();
        photos.forEach((photo) => photo.position && bounds.extend(photo.position));
        if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, maxZoom: 16 });
        framedRef.current = true;
      }
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
    return () => {
      map.off("idle", apply);
    };
  }, [map, photos]);

  useEffect(() => {
    if (!map) return;
    const select = () => {
      if (map.getLayer(SELECTED)) map.setFilter(SELECTED, ["==", ["get", "id"], selectedId ?? -1]);
      const photo = photos.find((candidate) => candidate.id === selectedId);
      if (photo?.position) map.easeTo({ center: photo.position, zoom: Math.max(map.getZoom(), 16) });
    };
    if (map.isStyleLoaded()) select();
    else map.once("idle", select);
    return () => {
      map.off("idle", select);
    };
    // Only when the selection changes, not on every list refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selectedId]);

  useEffect(() => {
    if (!map) return;
    const onClick = (event: MapLayerMouseEvent) => {
      const id = Number(event.features?.[0]?.properties?.id);
      if (Number.isFinite(id)) onSelectRef.current(id);
    };
    const enter = () => (map.getCanvas().style.cursor = "pointer");
    const leave = () => (map.getCanvas().style.cursor = "");
    map.on("click", POINTS, onClick);
    map.on("mouseenter", POINTS, enter);
    map.on("mouseleave", POINTS, leave);
    return () => {
      map.off("click", POINTS, onClick);
      map.off("mouseenter", POINTS, enter);
      map.off("mouseleave", POINTS, leave);
      if (map.getStyle()) removeAll(map);
    };
  }, [map]);
}
