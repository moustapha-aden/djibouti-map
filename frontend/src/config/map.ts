import type { LngLatBoundsLike, LngLatLike } from "maplibre-gl";

import type { FacilityCategory } from "@/types/infrastructure";
import type { MapDisplaySettings } from "@/types/map";

import { FACILITY_CATEGORY_IDS } from "./infrastructure";
import { DEFAULT_SATELLITE_PROVIDER } from "./mapSources";

/** MapLibre web worker, copied into /public by scripts/copy-maplibre-worker.mjs. */
export const MAPLIBRE_WORKER_PATH = "/vendor/maplibre-gl-worker.mjs";

/** Initial view: Djibouti-ville. */
export const DJIBOUTI_CITY_VIEW: { center: LngLatLike; zoom: number } = {
  center: [43.145, 11.589],
  zoom: 12.5,
};

/** Approximate geographic extent of the Republic of Djibouti (camera framing only, not a boundary). */
export const DJIBOUTI_COUNTRY_EXTENT: LngLatBoundsLike = [
  [41.75, 10.9],
  [43.45, 12.72],
];

/** Navigation area: Djibouti and its surroundings. */
export const MAP_MAX_BOUNDS: LngLatBoundsLike = [
  [39.5, 9.5],
  [45.5, 14],
];

export const MAP_ZOOM_LIMITS = { min: 6, max: 19 } as const;

export const MAP_MAX_PITCH = 75;

/** Camera pitch of the 3D view. */
export const VIEW_3D_PITCH = 60;

/** Pitch above which the camera is considered in 3D. */
export const TILTED_THRESHOLD = 5;

/** Duration of the 2D ⇄ 3D camera transition (ms). */
export const VIEW_TRANSITION_DURATION = 1200;

/** Vertical exaggeration bounds of the terrain. Capped to avoid visual distortion. */
export const TERRAIN_EXAGGERATION = { min: 1, max: 3, step: 0.5 } as const;

export const DEFAULT_MAP_SETTINGS: MapDisplaySettings = {
  basemap: "standard",
  satelliteProvider: DEFAULT_SATELLITE_PROVIDER,
  terrain: false,
  terrainExaggeration: 1.5,
  buildings3d: true,
  geoLayers: { region: true, district: true, neighborhood: true },
  facilities: {
    visible: true,
    categories: Object.fromEntries(FACILITY_CATEGORY_IDS.map((id) => [id, true])) as Record<FacilityCategory, boolean>,
  },
  addressing: true,
};
