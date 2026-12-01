import type { GeoLevel } from "./geography";
import type { FacilityCategory } from "./infrastructure";

export type MapLoadState =
  | { status: "loading" }
  | { status: "ready" }
  /** The map works but some sources failed (e.g. tiles while offline); every failing source is listed. */
  | { status: "degraded"; sources: string[] }
  /** The base map could not be initialized at all. */
  | { status: "error"; message: string };

export interface MapCamera {
  zoom: number;
  bearing: number;
  pitch: number;
  center: { lng: number; lat: number };
}

export type BasemapId = "standard" | "satellite" | "hybrid";

/** Imagery used by the satellite and hybrid base maps. */
export type SatelliteProviderId = "esri" | "sentinel2";

/** User-controlled display options, turned into a MapLibre style by composeMapStyle. */
export interface MapDisplaySettings {
  basemap: BasemapId;
  satelliteProvider: SatelliteProviderId;
  /** 3D terrain (DEM) and hillshade. */
  terrain: boolean;
  terrainExaggeration: number;
  /** Extrude buildings whose height is documented in OpenStreetMap. */
  buildings3d: boolean;
  /** Visibility of the administrative layers (regions, districts, neighborhoods). */
  geoLayers: Record<GeoLevel, boolean>;
  /** Facilities layer and visible categories. */
  facilities: { visible: boolean; categories: Record<FacilityCategory, boolean> };
}
