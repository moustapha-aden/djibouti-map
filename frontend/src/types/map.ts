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

/**
 * One imagery record published by Esri for a zoom range (World Imagery metadata).
 * Dates come from the provider: `acquisitionDate` is when the picture was taken,
 * `release` is the Esri update that published it (never confused).
 */
export interface EsriImageryRecord {
  /** ISO date (YYYY-MM-DD) of acquisition, null when Esri does not publish one (e.g. TerraColor). */
  acquisitionDate: string | null;
  resolutionMeters: number | null;
  /** Imagery vendor, e.g. "Vantor", "Earthstar Geographics". */
  vendor: string | null;
  /** Sensor or description, e.g. "GE01" (GeoEye-1), "WV03". */
  sensor: string | null;
  /** Product name, e.g. "Vivid Advanced", "TerraColor NextGen". */
  product: string | null;
  /** Esri release that published the imagery, e.g. "Maps 2024.R05". */
  release: string | null;
  minZoom: number;
  maxZoom: number;
}

/** Acquisition information of the imagery shown at the map center. Never guessed. */
export type ImageryInfo =
  /** Fixed mosaic whose dates are documented in the configuration (e.g. Sentinel-2 cloudless). */
  | { kind: "static"; title: string; detail: string }
  | { kind: "esri"; status: "loading" }
  | { kind: "esri"; status: "error" }
  | {
      kind: "esri";
      status: "ready";
      record: EsriImageryRecord;
      /** Zoom of the tiles displayed at the map center. */
      tileZoom: number;
      /** No more detailed Esri imagery at this zoom: the record shown is the most detailed one. */
      beyondNativeZoom: boolean;
      /** The map has moved and the new location is still being looked up. */
      updating: boolean;
    };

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
  /** Streets and validated addresses. */
  addressing: boolean;
}
