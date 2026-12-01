/**
 * External map data providers. Each entry documents its licence and coverage
 * of Djibouti; see documentation/sources-cartographiques.md.
 */

/**
 * Vector base map style: OpenFreeMap "Liberty" (OpenMapTiles schema,
 * OpenStreetMap data, ODbL). Also provides the building footprints and heights.
 */
export const VECTOR_STYLE_URL =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";

/** Name of the OpenMapTiles vector source inside the vector style. */
export const VECTOR_SOURCE_ID = "openmaptiles";

export interface RasterProvider {
  id: string;
  label: string;
  tiles: string[];
  tileSize: number;
  /** Highest zoom with native data; MapLibre over-zooms beyond it. */
  maxzoom: number;
  attribution: string;
}

/**
 * Sentinel-2 cloudless 2016 by EOX — CC BY 4.0 (free, including commercial use).
 * 10 m resolution: sharp at country/city scale, blurry at street level (> z14).
 */
const EOX_S2_CLOUDLESS_2016: RasterProvider = {
  id: "eox-s2cloudless-2016",
  label: "Sentinel-2 cloudless 2016 (EOX, 10 m)",
  tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"],
  tileSize: 256,
  maxzoom: 14,
  attribution:
    '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)',
};

/**
 * Esri World Imagery through ArcGIS Location Platform — requires an API key
 * (NEXT_PUBLIC_ARCGIS_API_KEY). Sub-metre imagery over Djibouti-ville.
 */
function esriWorldImagery(apiKey: string): RasterProvider {
  return {
    id: "esri-world-imagery",
    label: "Esri World Imagery (haute résolution)",
    tiles: [
      `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(apiKey)}`,
    ],
    tileSize: 256,
    maxzoom: 19,
    attribution: "Powered by Esri | Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
  };
}

const ARCGIS_API_KEY = process.env.NEXT_PUBLIC_ARCGIS_API_KEY;

/** Esri when an ArcGIS key is configured, otherwise the openly licensed Sentinel-2 mosaic. */
export const SATELLITE_PROVIDER: RasterProvider = ARCGIS_API_KEY
  ? esriWorldImagery(ARCGIS_API_KEY)
  : EOX_S2_CLOUDLESS_2016;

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
