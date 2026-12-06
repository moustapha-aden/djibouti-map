"use client";

import type { MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef } from "react";

import { GEO_LEVELS_BY_PRECISION } from "@/config/geography";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import { ADDRESS_POINT_LAYER_ID } from "@/lib/map/addressingLayers";
import { geographyFillLayerId, geographyPointLayerId } from "@/lib/map/geographyLayers";
import { FACILITY_POINT_LAYER_ID } from "@/lib/map/infrastructureLayers";
import type { GeoLevel } from "@/types/geography";

const FIT_PADDING = 60;
const FIT_MAX_ZOOM = 16;
const FACILITY_MIN_ZOOM = 16;

/**
 * Connects the PostGIS data to the map interactions. A click, in priority order:
 * provides a location to a form waiting for one, selects a facility, or selects
 * the most specific administrative area. Also frames the selection.
 */
export function GeographyMapBridge() {
  const { map } = useMap();
  const {
    select,
    selectFacility,
    selectAddress,
    selectedAddressId,
    selectedAddress,
    selection,
    selectedArea,
    selectedFacilityId,
    selectedFacility,
    fitRequest,
    isPickingLocation,
    isDrawing,
    resolvePickLocation,
  } = useGeography();
  const fittedRequest = useRef(0);

  useEffect(() => {
    if (!map) return;

    const existing = (layerIds: string[]) => layerIds.filter((layerId) => map.getLayer(layerId));
    const areaLayers = () =>
      existing(GEO_LEVELS_BY_PRECISION.flatMap((level) => [geographyPointLayerId(level), geographyFillLayerId(level)]));

    const handleClick = (event: MapMouseEvent) => {
      // Drawing a boundary: clicks place vertices, they never select an area.
      if (isDrawing) return;
      if (resolvePickLocation({ longitude: event.lngLat.lng, latitude: event.lngLat.lat })) return;

      const facilityLayers = existing([FACILITY_POINT_LAYER_ID]);
      if (facilityLayers.length > 0) {
        // A few pixels of tolerance: points are small targets, especially on touch screens.
        const { x, y } = event.point;
        const facility = map.queryRenderedFeatures(
          [
            [x - 6, y - 6],
            [x + 6, y + 6],
          ],
          { layers: facilityLayers },
        )[0];
        const facilityId = Number(facility?.properties.id);
        if (facility && Number.isInteger(facilityId)) {
          selectFacility(facilityId);
          return;
        }
      }

      // Houses (validated addresses): same tolerance as facilities.
      const addressLayers = existing([ADDRESS_POINT_LAYER_ID]);
      if (addressLayers.length > 0) {
        const { x, y } = event.point;
        const house = map.queryRenderedFeatures(
          [
            [x - 6, y - 6],
            [x + 6, y + 6],
          ],
          { layers: addressLayers },
        )[0];
        const addressId = Number(house?.properties.id);
        if (house && Number.isInteger(addressId)) {
          selectAddress(addressId, { fit: false });
          return;
        }
      }

      const layers = areaLayers();
      if (layers.length === 0) return;
      // Same tolerance as facilities: position dots of neighbourhoods are small targets.
      const { x, y } = event.point;
      const features = map.queryRenderedFeatures(
        [
          [x - 6, y - 6],
          [x + 6, y + 6],
        ],
        { layers },
      );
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
      if (isDrawing) return;
      const layers = [...existing([FACILITY_POINT_LAYER_ID, ADDRESS_POINT_LAYER_ID]), ...areaLayers()];
      const hovering = layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0;
      map.getCanvas().style.cursor = hovering ? "pointer" : "";
    };

    map.on("click", handleClick);
    map.on("mousemove", handleMove);
    return () => {
      map.off("click", handleClick);
      map.off("mousemove", handleMove);
    };
  }, [map, select, selectFacility, selectAddress, resolvePickLocation, isDrawing]);

  // Crosshair cursor while a form waits for a location (set on the container: it wins over hover).
  useEffect(() => {
    if (!map) return;
    const container = map.getCanvasContainer();
    container.style.cursor = isPickingLocation ? "crosshair" : "";
    return () => {
      container.style.cursor = "";
    };
  }, [map, isPickingLocation]);

  // Frame the selected area.
  useEffect(() => {
    if (!map || selectedArea.status !== "success" || fitRequest === fittedRequest.current) return;

    // Details of the previous selection may still be displayed while the new ones load.
    const area = selectedArea.data;
    if (!area || area.level !== selection?.level || area.id !== selection.id) return;

    const bbox = area.bbox;
    if (!bbox) {
      // No boundary yet: centre on the known position (OpenStreetMap place), if any.
      if (!area.label_point) return;
      fittedRequest.current = fitRequest;
      map.easeTo({ center: area.label_point, zoom: Math.max(map.getZoom(), FIT_MAX_ZOOM) });
      return;
    }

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

  // Centre on the selected house.
  useEffect(() => {
    if (!map || selectedAddress.status !== "success" || fitRequest === fittedRequest.current) return;
    const address = selectedAddress.data;
    if (!address || address.id !== selectedAddressId) return;

    fittedRequest.current = fitRequest;
    map.easeTo({ center: [address.location.longitude, address.location.latitude], zoom: Math.max(map.getZoom(), 18) });
  }, [map, selectedAddressId, selectedAddress, fitRequest]);

  // Centre on the selected facility.
  useEffect(() => {
    if (!map || selectedFacility.status !== "success" || fitRequest === fittedRequest.current) return;

    const facility = selectedFacility.data;
    if (!facility || facility.id !== selectedFacilityId) return;

    fittedRequest.current = fitRequest;
    map.easeTo({
      center: [facility.location.longitude, facility.location.latitude],
      zoom: Math.max(map.getZoom(), FACILITY_MIN_ZOOM),
    });
  }, [map, selectedFacilityId, selectedFacility, fitRequest]);

  return null;
}
