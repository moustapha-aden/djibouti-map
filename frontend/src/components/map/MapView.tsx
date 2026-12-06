"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import { getVersion, Map as MapLibreMap, ScaleControl, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import {
  DJIBOUTI_CITY_VIEW,
  MAP_MAX_BOUNDS,
  MAP_MAX_PITCH,
  MAP_ZOOM_LIMITS,
  MAPLIBRE_WORKER_PATH,
} from "@/config/map";
import { VECTOR_SOURCE_ID } from "@/config/mapSources";
import { useMapController } from "@/hooks/useMap";
import { ADDRESS_SOURCE_ID, STREET_SOURCE_ID } from "@/lib/map/addressingLayers";
import { isGeographySource } from "@/lib/map/geographyLayers";
import { SOURCE_IDS } from "@/lib/map/ids";
import { FACILITY_SOURCE_ID } from "@/lib/map/infrastructureLayers";
import { parseViewHash, VIEW_HASH_PARAM } from "@/lib/map/viewHash";

// The version query busts the browser cache whenever maplibre-gl is upgraded.
setWorkerUrl(`${MAPLIBRE_WORKER_PATH}?v=${getVersion()}`);

const BASEMAP_UNAVAILABLE = "Le fond cartographique n'a pas pu être chargé.";

/** Prefix of the sources and layers created by the boundary drawing tool (terra-draw). */
/** Layers added at runtime that survive base map changes: drawing (terra-draw) and route. */
const KEPT_PREFIXES = ["td-", "dm-route", "dm-me"];
const isKept = (id: string) => KEPT_PREFIXES.some((prefix) => id.startsWith(prefix));

const SOURCE_LABELS: Record<string, string> = {
  [VECTOR_SOURCE_ID]: "Fond vectoriel OpenStreetMap",
  [SOURCE_IDS.satellite]: "Imagerie satellite",
  [SOURCE_IDS.terrainDem]: "Modèle d'élévation (relief)",
  [SOURCE_IDS.hillshadeDem]: "Modèle d'élévation (relief)",
};

function sourceLabel(sourceId: string | undefined): string {
  if (sourceId && isGeographySource(sourceId)) return "Limites administratives (API Laravel)";
  if (sourceId === FACILITY_SOURCE_ID) return "Équipements (API Laravel)";
  if (sourceId === STREET_SOURCE_ID || sourceId === ADDRESS_SOURCE_ID) return "Adressage (API Laravel)";
  return (sourceId && SOURCE_LABELS[sourceId]) || "Données cartographiques";
}

interface MapViewProps {
  /** Complete style (see composeMapStyle). Changes are applied as a diff, never by re-creating the map. */
  style: StyleSpecification;
}

/**
 * Owns the MapLibre lifecycle: the map is created once on mount and removed on
 * unmount. Client-only (loaded through next/dynamic with ssr: false).
 */
export function MapView({ style }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const appliedStyleRef = useRef<StyleSpecification | null>(null);
  const [initialStyle] = useState(style);
  // Read once: MapLibre clears the hash when a map is removed (Strict Mode remount, retry).
  const [initialView] = useState(
    () => parseViewHash(window.location.hash) ?? { ...DJIBOUTI_CITY_VIEW, bearing: 0, pitch: 0 },
  );
  const { setMap, setLoadState } = useMapController();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Guards deferred updates against an already disposed map (React Strict Mode remounts).
    let disposed = false;
    const whenActive = (update: () => void) => queueMicrotask(() => !disposed && update());

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: initialStyle,
        ...initialView,
        minZoom: MAP_ZOOM_LIMITS.min,
        maxZoom: MAP_ZOOM_LIMITS.max,
        maxPitch: MAP_MAX_PITCH,
        maxBounds: MAP_MAX_BOUNDS,
        attributionControl: { compact: true },
        // Keeps the shareable view in the URL: #map=zoom/lat/lng/bearing/pitch.
        hash: VIEW_HASH_PARAM,
      });
    } catch (error) {
      // Typically: WebGL not supported or disabled.
      const detail = error instanceof Error ? error.message : String(error);
      whenActive(() => setLoadState({ status: "error", message: `Impossible d'initialiser la carte (${detail}).` }));
      return () => {
        disposed = true;
      };
    }

    mapRef.current = map;
    appliedStyleRef.current = initialStyle;
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");

    let loaded = false;
    map.once("load", () => {
      loaded = true;
      setLoadState({ status: "ready" });
    });
    map.on("error", (event) => {
      // Already surfaced in the UI: logged as a warning for diagnostics only.
      console.warn("[MapView]", event.error);
      if (!loaded) {
        setLoadState({ status: "error", message: BASEMAP_UNAVAILABLE });
        return;
      }
      // Every failing source stays listed, so one source cannot hide another.
      const label = sourceLabel((event as { sourceId?: string }).sourceId);
      setLoadState((current) => {
        const sources = current.status === "degraded" ? current.sources : [];
        return sources.includes(label) ? current : { status: "degraded", sources: [...sources, label] };
      });
    });

    // Keeps the canvas in sync when side panels open or close.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    whenActive(() => setMap(map));

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      mapRef.current = null;
      setMap(null);
      map.remove();
    };
  }, [initialStyle, initialView, setMap, setLoadState]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || style === appliedStyleRef.current) return;

    appliedStyleRef.current = style;
    map.setStyle(style, {
      diff: true,
      // A boundary being drawn (terra-draw, "td-") and a route ("dm-route") survive style changes.
      transformStyle: (previous, next) => {
        if (!previous) return next;
        const drawingSources = Object.fromEntries(Object.entries(previous.sources).filter(([id]) => isKept(id)));
        const drawingLayers = previous.layers.filter((layer) => isKept(layer.id));
        return drawingLayers.length === 0 ? next : { ...next, sources: { ...next.sources, ...drawingSources }, layers: [...next.layers, ...drawingLayers] };
      },
    });
  }, [style]);

  // MapLibre forces `position: relative` on its container, so sizing is done by the wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
