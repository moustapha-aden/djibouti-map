import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec";
import { LngLatBounds, type GeoJSONSource, type MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useRef } from "react";

import type { ContestCommuneCollection } from "@/types/contest";

import { useMap } from "./useMap";

/** Kept by MapView when the base map changes (prefix "dm-contest"). */
const SOURCE = "dm-contest-participant-communes";
const FILL = "dm-contest-participant-communes-fill";
const LINE = "dm-contest-participant-communes-line";
const SELECTED = "dm-contest-participant-communes-selected";
const LABELS = "dm-contest-participant-communes-labels";

/** Reserved (blue), full (grey), open (green). */
function colorOf(reservedId: number | null): unknown {
  return ["case", ["==", ["get", "commune_id"], reservedId ?? -1], "#1f6fa8", ["<=", ["coalesce", ["get", "remaining"], 0], 0], "#9ca3af", "#12ad2b"];
}

function layers(reservedId: number | null, selectedId: number | null): LayerSpecification[] {
  return [
    { id: FILL, type: "fill", source: SOURCE, paint: { "fill-color": colorOf(reservedId) as never, "fill-opacity": 0.25 } },
    { id: LINE, type: "line", source: SOURCE, paint: { "line-color": colorOf(reservedId) as never, "line-width": 2.5 } },
    { id: SELECTED, type: "line", source: SOURCE, filter: ["==", ["get", "commune_id"], selectedId ?? -1], paint: { "line-color": "#ffffff", "line-width": 5 } },
    {
      id: LABELS,
      type: "symbol",
      source: SOURCE,
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 14 },
      paint: { "text-color": "#17222c", "text-halo-color": "#ffffff", "text-halo-width": 1.8 },
    },
  ] as LayerSpecification[];
}

/**
 * « Ma commune »: the open communes of the participant's city drawn on the main map (outline =
 * district of the map). A click on a commune selects it; the communes are framed once.
 */
export function useParticipantCommuneLayers(communes: ContestCommuneCollection, selectedId: number | null, reservedId: number | null, onSelect: (communeId: number) => void) {
  const { map } = useMap();
  const onSelectRef = useRef(onSelect);
  const framedRef = useRef(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      const data = { ...communes, features: communes.features.filter((feature) => feature.geometry !== null) };
      const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
      if (source) source.setData(data as never);
      else map.addSource(SOURCE, { type: "geojson", data: data as never });
      layers(reservedId, selectedId).forEach((layer) => {
        if (!map.getLayer(layer.id)) map.addLayer(layer);
      });
      map.setPaintProperty(FILL, "fill-color", colorOf(reservedId) as never);
      map.setPaintProperty(LINE, "line-color", colorOf(reservedId) as never);
      map.setFilter(SELECTED, ["==", ["get", "commune_id"], selectedId ?? -1]);

      if (!framedRef.current && data.features.length > 0) {
        const bounds = new LngLatBounds();
        const extend = (value: unknown): void => {
          if (Array.isArray(value) && typeof value[0] === "number") bounds.extend(value as [number, number]);
          else if (Array.isArray(value)) value.forEach(extend);
        };
        data.features.forEach((feature) => extend(feature.geometry?.coordinates));
        if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, maxZoom: 15, duration: 0 });
        framedRef.current = true;
      }
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
    return () => {
      map.off("idle", apply);
    };
  }, [map, communes, selectedId, reservedId]);

  useEffect(() => {
    if (!map) return;
    const onClick = (event: MapLayerMouseEvent) => {
      const id = Number(event.features?.[0]?.properties?.commune_id);
      if (Number.isFinite(id) && id > 0) onSelectRef.current(id);
    };
    const enter = () => (map.getCanvas().style.cursor = "pointer");
    const leave = () => (map.getCanvas().style.cursor = "");
    map.on("click", FILL, onClick);
    map.on("mouseenter", FILL, enter);
    map.on("mouseleave", FILL, leave);
    return () => {
      map.off("click", FILL, onClick);
      map.off("mouseenter", FILL, enter);
      map.off("mouseleave", FILL, leave);
      if (!map.getStyle()) return;
      [LABELS, SELECTED, LINE, FILL].forEach((id) => map.getLayer(id) && map.removeLayer(id));
      if (map.getSource(SOURCE)) map.removeSource(SOURCE);
    };
  }, [map]);
}
