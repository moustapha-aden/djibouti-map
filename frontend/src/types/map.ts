export type MapLoadState =
  | { status: "loading" }
  | { status: "ready" }
  /** The map works but some resources failed (e.g. tiles of a source while offline). */
  | { status: "degraded"; message: string }
  /** The base map could not be initialized at all. */
  | { status: "error"; message: string };

export interface MapCamera {
  zoom: number;
  bearing: number;
  pitch: number;
  center: { lng: number; lat: number };
}

import type { GeoLevel } from "./geography";

export type BasemapId = "standard" | "satellite" | "hybrid";

/** User-controlled display options, turned into a MapLibre style by composeMapStyle. */
export interface MapDisplaySettings {
  basemap: BasemapId;
  /** 3D terrain (DEM) and hillshade. */
  terrain: boolean;
  terrainExaggeration: number;
  /** Extrude buildings whose height is documented in OpenStreetMap. */
  buildings3d: boolean;
  /** Visibility of the administrative layers (regions, districts, neighborhoods). */
  geoLayers: Record<GeoLevel, boolean>;
}
