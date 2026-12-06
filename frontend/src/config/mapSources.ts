/**
 * External map data providers. Each entry documents its licence and coverage
 * of Djibouti; see documentation/sources-cartographiques.md.
 */

import type { SatelliteProviderId } from "@/types/map";

/**
 * Vector base map style: OpenFreeMap "Liberty" (OpenMapTiles schema,
 * OpenStreetMap data, ODbL). Also provides the building footprints and heights.
 */
export const VECTOR_STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";

/** Name of the OpenMapTiles vector source inside the vector style. */
export const VECTOR_SOURCE_ID = "openmaptiles";

export interface RasterProvider {
  id: SatelliteProviderId;
  label: string;
  description: string;
  tiles: string[];
  tileSize: number;
  /** Highest zoom with native data; MapLibre over-zooms beyond it (no extra tile requests). */
  maxzoom: number;
  attribution: string;
  /**
   * Where the acquisition dates come from: documented once for a fixed mosaic,
   * or read from the Esri metadata at the map center.
   */
  acquisition: { kind: "static"; title: string; detail: string } | { kind: "esri" };
}

/**
 * Sentinel-2 cloudless 2016 by EOX — CC BY 4.0 (free, including commercial use, no key).
 * 10 m resolution: sharp at country/city scale, blurry at street level (> z14).
 */
const SENTINEL2: RasterProvider = {
  id: "sentinel2",
  label: "Sentinel-2 (EOX)",
  description: "10 m · libre (CC BY 4.0), sans clé",
  tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"],
  tileSize: 256,
  maxzoom: 14,
  attribution:
    '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)',
  // Dates published with the layer (attribution above): a single 2016 mosaic, completed with 2017 scenes.
  acquisition: {
    kind: "static",
    title: "Prises de vue 2016–2017",
    detail: "Mosaïque Sentinel-2 cloudless (EOX) · 10 m",
  },
};

/**
 * Public metadata of Esri World Imagery (no key, CORS enabled). ibasemaps-api does not
 * expose it; its tiles were checked byte-for-byte identical to this service's tiles
 * (27/27 tiles over Djibouti, 01/12/2026), so these dates describe the displayed imagery.
 */
export const ESRI_IMAGERY_METADATA_URL =
  process.env.NEXT_PUBLIC_ESRI_IMAGERY_METADATA_URL ??
  "https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/identify";

/**
 * Esri World Imagery through ArcGIS Location Platform (requests to ibasemaps-api.arcgis.com
 * count as "basemap tiles": 2M free per month; a free account is cut off, not billed, beyond).
 * Over Djibouti (verified 01/12/2026): Vantor imagery 0.31–0.5 m acquired between 20/05/2022
 * (Tadjourah) and 05/02/2024 (Djibouti-ville), published up to zoom 17, 18 or 19 depending on
 * the area ("World Imagery" z12–17, "High Resolution 60cm" z18, "High Resolution 30cm" z19).
 * The acquisition date at the map center is read from ESRI_IMAGERY_METADATA_URL.
 * The key is public by nature (sent with every tile request): restrict it by referrer
 * and to the Basemaps privilege in the ArcGIS dashboard.
 */
function esriWorldImagery(apiKey: string): RasterProvider {
  return {
    id: "esri",
    label: "Esri World Imagery",
    description: "0,3–0,5 m sur Djibouti · clé ArcGIS",
    tiles: [
      `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(apiKey)}`,
    ],
    tileSize: 256,
    // Native tiles exist up to z19 over Djibouti: capping lower would stretch tiles (blur).
    maxzoom: 19,
    // Required attribution; copyright text published by the World_Imagery service.
    attribution: "Powered by Esri | Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community",
    acquisition: { kind: "esri" },
  };
}

const ARCGIS_API_KEY = process.env.NEXT_PUBLIC_ARCGIS_API_KEY?.trim() || null;

/** Imagery providers usable in this environment (Esri only when a key is configured). */
export const SATELLITE_PROVIDERS: Partial<Record<SatelliteProviderId, RasterProvider>> = {
  ...(ARCGIS_API_KEY ? { esri: esriWorldImagery(ARCGIS_API_KEY) } : {}),
  sentinel2: SENTINEL2,
};

/**
 * Default imagery: NEXT_PUBLIC_SATELLITE_PROVIDER when available, otherwise Esri if a key
 * is configured, otherwise Sentinel-2.
 */
export const DEFAULT_SATELLITE_PROVIDER: SatelliteProviderId = (() => {
  const requested = process.env.NEXT_PUBLIC_SATELLITE_PROVIDER;
  if ((requested === "esri" || requested === "sentinel2") && SATELLITE_PROVIDERS[requested]) return requested;
  return SATELLITE_PROVIDERS.esri ? "esri" : "sentinel2";
})();

/** Provider to use, falling back to Sentinel-2 when the requested one is unavailable. */
export function satelliteProvider(id: SatelliteProviderId): RasterProvider {
  return SATELLITE_PROVIDERS[id] ?? SENTINEL2;
}

/**
 * Terrain Tiles on AWS (Mapzen / Tilezen Joerd), Terrarium encoding.
 * Over Djibouti the elevation comes from SRTM and GMTED2010 (USGS) and ETOPO1 (NOAA).
 * maxzoom 13 ≈ native SRTM resolution (~30 m): higher zooms add no real detail.
 */
export const TERRAIN_DEM = {
  tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  encoding: "terrarium" as const,
  tileSize: 256,
  maxzoom: 13,
  attribution:
    'Relief : <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> — SRTM &amp; GMTED2010 courtesy of the U.S. Geological Survey, ETOPO1 NOAA',
};
