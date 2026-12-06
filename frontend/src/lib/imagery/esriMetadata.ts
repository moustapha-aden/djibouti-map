import { ESRI_IMAGERY_METADATA_URL } from "@/config/mapSources";
import type { EsriImageryRecord } from "@/types/map";

/**
 * Esri World Imagery metadata layers that describe the displayed tiles:
 * 0 "World Imagery" (z12–17), 1 "Low Resolution 15m Imagery" (z0–11),
 * 2 "High Resolution 60cm Imagery" (z18), 3 "High Resolution 30cm Imagery" (z19).
 * Each record carries its own MinMapLevel / MaxMapLevel.
 */
const METADATA_LAYERS = "all:0,1,2,3";

const REQUEST_TIMEOUT_MS = 10_000;

/** ~110 m: one request per neighbourhood; every zoom level is answered by the same response. */
const LOCATION_PRECISION = 3;

type Attributes = Record<string, string | number | null | undefined>;

interface IdentifyResponse {
  results?: { attributes?: Attributes }[];
  error?: { message?: string };
}

/** Esri writes missing values as the string "Null". */
function text(value: Attributes[string]): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed === "" || trimmed.toLowerCase() === "null" ? null : trimmed;
}

function numberOrNull(value: Attributes[string]): number | null {
  const raw = text(value);
  if (raw === null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/** "20240205" → "2024-02-05"; anything that is not a real calendar date → null. */
export function parseEsriDate(value: Attributes[string]): string | null {
  const raw = text(value);
  const match = raw?.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const valid =
    date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
  return valid ? `${year}-${month}-${day}` : null;
}

/** Field names differ between layers (aliases on layer 0/2/3, raw names elsewhere). */
function field(attributes: Attributes, ...names: string[]): Attributes[string] {
  for (const name of names) {
    if (attributes[name] !== undefined) return attributes[name];
  }
  return undefined;
}

export function parseIdentifyResponse(response: IdentifyResponse): EsriImageryRecord[] {
  return (response.results ?? []).flatMap(({ attributes }) => {
    if (!attributes) return [];
    const minZoom = numberOrNull(field(attributes, "MinMapLevel"));
    const maxZoom = numberOrNull(field(attributes, "MaxMapLevel"));
    if (minZoom === null || maxZoom === null) return [];
    return [
      {
        acquisitionDate: parseEsriDate(field(attributes, "DATE (YYYYMMDD)", "SRC_DATE")),
        resolutionMeters: numberOrNull(field(attributes, "RESOLUTION (M)", "SRC_RES")),
        vendor: text(field(attributes, "SOURCE", "NICE_DESC")),
        sensor: text(field(attributes, "DESCRIPTION", "SRC_DESC")),
        product: text(field(attributes, "SOURCE_INFO", "NICE_NAME")),
        release: text(field(attributes, "ReleaseName")),
        minZoom,
        maxZoom,
      },
    ];
  });
}

/**
 * Zoom of the raster tiles MapLibre displays at the center: 256 px tiles are requested at
 * round(zoom + 1) (see coveringZoomLevel, raster sources use roundZoom), capped at maxzoom.
 */
export function rasterTileZoom(mapZoom: number, sourceMaxZoom: number): number {
  return Math.min(sourceMaxZoom, Math.max(0, Math.round(mapZoom + 1)));
}

/**
 * Record of the imagery displayed at a tile zoom. When Esri has nothing more detailed at that
 * zoom (e.g. Tadjourah stops at z17), the most detailed record below is returned and flagged.
 */
export function selectRecordForZoom(
  records: EsriImageryRecord[],
  tileZoom: number,
): { record: EsriImageryRecord; beyondNativeZoom: boolean } | null {
  const exact = records.find((record) => record.minZoom <= tileZoom && tileZoom <= record.maxZoom);
  if (exact) return { record: exact, beyondNativeZoom: false };

  const below = records
    .filter((record) => record.maxZoom < tileZoom)
    .sort((a, b) => b.maxZoom - a.maxZoom)[0];
  return below ? { record: below, beyondNativeZoom: true } : null;
}

export function locationKey(lng: number, lat: number): string {
  return `${lng.toFixed(LOCATION_PRECISION)},${lat.toFixed(LOCATION_PRECISION)}`;
}

const cache = new Map<string, Promise<EsriImageryRecord[]>>();

/**
 * Imagery records at a point (public Esri service, no key sent). Responses are cached per
 * location; a failed lookup is forgotten so that it can be retried.
 */
export function fetchEsriImageryRecords(lng: number, lat: number): Promise<EsriImageryRecord[]> {
  const key = locationKey(lng, lat);
  const cached = cache.get(key);
  if (cached) return cached;

  const [x, y] = key.split(",");
  const params = new URLSearchParams({
    geometry: `${x},${y}`,
    geometryType: "esriGeometryPoint",
    sr: "4326",
    tolerance: "0",
    mapExtent: `${x},${y},${x},${y}`,
    imageDisplay: "1,1,96",
    layers: METADATA_LAYERS,
    returnGeometry: "false",
    f: "json",
  });

  const request = fetch(`${ESRI_IMAGERY_METADATA_URL}?${params}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Métadonnées Esri : HTTP ${response.status}`);
      const body = (await response.json()) as IdentifyResponse;
      if (body.error) throw new Error(`Métadonnées Esri : ${body.error.message ?? "erreur"}`);
      return parseIdentifyResponse(body);
    })
    .catch((error: unknown) => {
      cache.delete(key);
      throw error;
    });

  cache.set(key, request);
  return request;
}
