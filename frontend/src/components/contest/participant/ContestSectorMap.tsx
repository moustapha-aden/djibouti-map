"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { getVersion, LngLatBounds, Map as MapLibreMap, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { DJIBOUTI_CITY_VIEW, MAP_MAX_BOUNDS, MAPLIBRE_WORKER_PATH } from "@/config/map";
import { loadVectorStyle } from "@/services/vectorStyleService";
import type { ReservableSectors } from "@/types/contest";

setWorkerUrl(`${MAPLIBRE_WORKER_PATH}?v=${getVersion()}`);

const SOURCE = "dm-contest-reservable";
const FILL_LAYER = "dm-contest-reservable-fill";

interface ContestSectorMapProps {
  sectors: ReservableSectors;
  selectedId: number | null;
  reservedId: number | null;
  onSelect: (sectorId: number) => void;
}

/** Same expression for fill and outline: reserved (blue), full (grey), open (green). */
function colorExpression(reservedId: number | null): unknown {
  return ["case", ["==", ["get", "id"], reservedId ?? -1], "#1f6fa8", ["<=", ["get", "remaining"], 0], "#9ca3af", "#12ad2b"];
}

/**
 * Map of the published sectors of the participant's city (OpenStreetMap base, attributions
 * shown by MapLibre). A tap on a sector selects it. Created once; data changes are pushed.
 */
export default function ContestSectorMap({ sectors, selectedId, reservedId, onSelect }: ContestSectorMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const controller = new AbortController();
    let map: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    loadVectorStyle(controller.signal).then(
      (style) => {
        if (controller.signal.aborted) return;
        map = new MapLibreMap({ container, style, ...DJIBOUTI_CITY_VIEW, maxBounds: MAP_MAX_BOUNDS, attributionControl: { compact: true } });
        mapRef.current = map;
        resizeObserver = new ResizeObserver(() => map?.resize());
        resizeObserver.observe(container);
        map.on("error", (event) => {
          console.warn("[ContestSectorMap]", event.error);
          if (!map?.loaded()) setError("Le fond de carte n'a pas pu être chargé. Vérifie ta connexion puis recharge la page.");
        });
        map.once("load", () => {
          if (!map) return;
          map.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          map.addLayer({ id: FILL_LAYER, type: "fill", source: SOURCE, paint: { "fill-color": colorExpression(null) as never, "fill-opacity": 0.3 } });
          map.addLayer({ id: "dm-contest-reservable-line", type: "line", source: SOURCE, paint: { "line-color": colorExpression(null) as never, "line-width": 2 } });
          map.addLayer({ id: "dm-contest-reservable-selected", type: "line", source: SOURCE, filter: ["==", ["get", "id"], -1], paint: { "line-color": "#ffffff", "line-width": 5 } });
          map.addLayer({
            id: "dm-contest-reservable-labels",
            type: "symbol",
            source: SOURCE,
            layout: { "text-field": ["get", "code"], "text-font": ["Noto Sans Bold"], "text-size": 12 },
            paint: { "text-color": "#17222c", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
          });
          map.on("click", FILL_LAYER, (event: MapLayerMouseEvent) => {
            const id = Number(event.features?.[0]?.properties?.id);
            if (Number.isFinite(id)) onSelectRef.current(id);
          });
          map.on("mouseenter", FILL_LAYER, () => map && (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", FILL_LAYER, () => map && (map.getCanvas().style.cursor = ""));
          setReady(true);
        });
      },
      (failure: unknown) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "La carte n'a pas pu être chargée.");
      },
    );

    return () => {
      controller.abort();
      resizeObserver?.disconnect();
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // New data: draw it and frame every sector once.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(sectors as never);
    const bounds = new LngLatBounds();
    sectors.features.forEach((feature) => feature.geometry?.coordinates.flat().forEach((point) => bounds.extend(point)));
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40, maxZoom: 16, duration: 0 });
  }, [ready, sectors]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setPaintProperty(FILL_LAYER, "fill-color", colorExpression(reservedId) as never);
    map.setPaintProperty("dm-contest-reservable-line", "line-color", colorExpression(reservedId) as never);
    map.setFilter("dm-contest-reservable-selected", ["==", ["get", "id"], selectedId ?? -1]);
  }, [ready, selectedId, reservedId]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-heritage-sand">
      {/* Not "absolute inset-0": maplibre-gl.css (unlayered) sets position: relative on the
          container and wins over Tailwind's layered utilities, which left it 0 px high. */}
      <div ref={containerRef} className="h-full w-full" />
      {error && (
        <p role="alert" className="absolute inset-x-0 top-1/2 px-4 text-center text-sm text-heritage-red">
          {error}
        </p>
      )}
    </div>
  );
}
