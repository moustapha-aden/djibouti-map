import type { LayerSpecification, SourceSpecification } from "@maplibre/maplibre-gl-style-spec";

import { addressesGeojsonUrl, streetsGeojsonUrl } from "@/services/addressingService";

export interface AddressingOverlay {
  /** Data version: a new value makes MapLibre reload the GeoJSON after a change. */
  dataVersion: number;
  visible: boolean;
  /** Labels are drawn light on imagery, dark on the standard map. */
  onImagery: boolean;
}

export const STREET_SOURCE_ID = "dm-streets";
export const ADDRESS_SOURCE_ID = "dm-addresses";
export const ADDRESS_POINT_LAYER_ID = "dm-addresses-points";

const ATTRIBUTION = "Adressage : base Djibouti Map (relevés de terrain validés)";

export function addressingSources(overlay: AddressingOverlay): Record<string, SourceSpecification> {
  if (!overlay.visible) return {};

  return {
    [STREET_SOURCE_ID]: { type: "geojson", data: streetsGeojsonUrl(overlay.dataVersion), promoteId: "id", attribution: ATTRIBUTION },
    // Public layer: validated addresses only (proposals stay in the staff screens).
    [ADDRESS_SOURCE_ID]: { type: "geojson", data: addressesGeojsonUrl(overlay.dataVersion), promoteId: "id" },
  };
}

/** Street lines (dashed while the name is only proposed), below the base map labels. */
export function streetLayers(overlay: AddressingOverlay): LayerSpecification[] {
  if (!overlay.visible) return [];

  return [
    {
      id: "dm-streets-validated",
      type: "line",
      source: STREET_SOURCE_ID,
      filter: ["==", ["get", "status"], "validated"],
      paint: { "line-color": "#f59e0b", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 18, 5], "line-opacity": 0.9 },
    },
    {
      id: "dm-streets-proposed",
      type: "line",
      source: STREET_SOURCE_ID,
      filter: ["==", ["get", "status"], "proposed"],
      paint: {
        "line-color": "#f59e0b",
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.2, 18, 4],
        "line-opacity": 0.8,
        "line-dasharray": [2, 1.5],
      },
    },
  ];
}

/**
 * Street names, ABOVE the base map labels: on a collision MapLibre keeps the upper layer,
 * so the platform's names win over the base map's. Bold, sized with the zoom, thick halo.
 */
export function streetLabelLayers(overlay: AddressingOverlay): LayerSpecification[] {
  if (!overlay.visible) return [];

  return [
    {
      id: "dm-streets-labels",
      type: "symbol",
      source: STREET_SOURCE_ID,
      minzoom: 13.5,
      layout: {
        "symbol-placement": "line",
        "symbol-spacing": 280,
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 13.5, 11, 16, 13.5, 19, 16],
        "text-letter-spacing": 0.02,
        "text-max-angle": 35,
      },
      paint: overlay.onImagery
        ? { "text-color": "#ffffff", "text-halo-color": "rgba(0, 0, 0, 0.9)", "text-halo-width": 2 }
        : { "text-color": "#7c2d12", "text-halo-color": "#ffffff", "text-halo-width": 2.2 },
    },
  ];
}

/** Validated addresses: door points from zoom 15, house numbers from zoom 17. */
export function addressLayers(overlay: AddressingOverlay): LayerSpecification[] {
  if (!overlay.visible) return [];

  return [
    {
      id: ADDRESS_POINT_LAYER_ID,
      type: "circle",
      source: ADDRESS_SOURCE_ID,
      minzoom: 15,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 4, 17, 6, 19, 9],
        "circle-color": "#f59e0b",
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1,
      },
    },
    {
      id: "dm-addresses-numbers",
      type: "symbol",
      source: ADDRESS_SOURCE_ID,
      minzoom: 17,
      filter: ["has", "number"],
      layout: {
        "text-field": ["get", "number"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 10,
        "text-offset": [0, 0.9],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: overlay.onImagery
        ? { "text-color": "#ffffff", "text-halo-color": "rgba(0, 0, 0, 0.85)", "text-halo-width": 1.2 }
        : { "text-color": "#78350f", "text-halo-color": "#ffffff", "text-halo-width": 1.2 },
    },
  ];
}
