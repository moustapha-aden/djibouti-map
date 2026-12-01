"use client";

import type { MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef } from "react";

import { GEO_LEVELS_BY_PRECISION } from "@/config/geography";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import { geographyFillLayerId } from "@/lib/map/geographyLayers";
import type { GeoLevel } from "@/types/geography";

const FIT_PADDING = 60;
const FIT_MAX_ZOOM = 16;

/**
 * Connects the administrative polygons to the map interactions:
 * click to select (most specific level first), pointer cursor, and automatic
 * framing of the selected area.
 */
export function GeographyMapBridge() {
  const { map } = useMap();
  const { select, selection, selectedArea, fitRequest } = useGeography();
  const fittedRequest = useRef(0);

  useEffect(() => {
    if (!map) return;

    const clickableLayers = () =>
      GEO_LEVELS_BY_PRECISION.map(geographyFillLayerId).filter((layerId) => map.getLayer(layerId));

    const handleClick = (event: MapMouseEvent) => {
      const layers = clickableLayers();
      if (layers.length === 0) return;

      const features = map.queryRenderedFeatures(event.point, { layers });
      for (const level of GEO_LEVELS_BY_PRECISION) {
        const feature = features.find((candidate) => candidate.properties.level === level);
        const id = Number(feature?.properties.id);
        if (feature && Number.isInteger(id)) {
          select({ level: level as GeoLevel, id });
          return;
        }
      }
    };

    const handleMove = (event: MapMouseEvent) => {
      const layers = clickableLayers();
      const hovering = layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0;
      map.getCanvas().style.cursor = hovering ? "pointer" : "";
    };

    map.on("click", handleClick);
    map.on("mousemove", handleMove);
    return () => {
      map.off("click", handleClick);
      map.off("mousemove", handleMove);
    };
  }, [map, select]);

  useEffect(() => {
    if (!map || selectedArea.status !== "success" || fitRequest === fittedRequest.current) return;

    // Details of the previous selection may still be displayed while the new ones load.
    const area = selectedArea.data;
    if (!area || area.level !== selection?.level || area.id !== selection.id) return;

    const bbox = area.bbox;
    if (!bbox) return;

    fittedRequest.current = fitRequest;
    const [west, south, east, north] = bbox;
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM },
    );
  }, [map, selection, selectedArea, fitRequest]);

  return null;
}
