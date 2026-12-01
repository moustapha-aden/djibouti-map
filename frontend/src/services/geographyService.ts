import { API_BASE_URL } from "@/config/app";
import { GEO_LEVELS } from "@/config/geography";
import { fetchJson, sendJson } from "@/lib/http";
import type {
  AdministrativeArea,
  AreaDetails,
  AreaPayload,
  GeoLevel,
  GeographySummary,
  ImportOptions,
  ImportResult,
  SearchResult,
} from "@/types/geography";

const levelUrl = (level: GeoLevel) => `${API_BASE_URL}/v1/${GEO_LEVELS[level].endpoint}`;

export function listAreas(
  level: GeoLevel,
  filters: { q?: string; parentId?: number | null },
  signal: AbortSignal,
): Promise<AdministrativeArea[]> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  const parentKey = GEO_LEVELS[level].parentKey;
  if (parentKey && filters.parentId) params.set(parentKey, String(filters.parentId));

  return fetchJson<{ data: AdministrativeArea[] }>(`${levelUrl(level)}?${params}`, { signal, cache: "no-store" }).then(
    (response) => response.data,
  );
}

export function getArea(level: GeoLevel, id: number, signal: AbortSignal): Promise<AreaDetails> {
  return fetchJson<{ data: AreaDetails }>(`${levelUrl(level)}/${id}`, { signal, cache: "no-store" }).then(
    (response) => response.data,
  );
}

export function createArea(level: GeoLevel, payload: AreaPayload): Promise<AreaDetails> {
  return sendJson<{ data: AreaDetails }>(levelUrl(level), "POST", payload).then((response) => response.data);
}

export function updateArea(level: GeoLevel, id: number, payload: Partial<AreaPayload>): Promise<AreaDetails> {
  return sendJson<{ data: AreaDetails }>(`${levelUrl(level)}/${id}`, "PATCH", payload).then((response) => response.data);
}

export function deleteArea(level: GeoLevel, id: number): Promise<void> {
  return fetchJson<void>(`${levelUrl(level)}/${id}`, { method: "DELETE" });
}

export function searchGeography(query: string, signal: AbortSignal): Promise<SearchResult[]> {
  const params = new URLSearchParams({ q: query });
  return fetchJson<{ data: SearchResult[] }>(`${API_BASE_URL}/v1/geography/search?${params}`, { signal }).then(
    (response) => response.data,
  );
}

export function getGeographySummary(signal: AbortSignal): Promise<GeographySummary> {
  return fetchJson<{ data: GeographySummary }>(`${API_BASE_URL}/v1/geography/summary`, {
    signal,
    cache: "no-store",
  }).then((response) => response.data);
}

export function importGeoJson(level: GeoLevel, options: ImportOptions): Promise<ImportResult> {
  const form = new FormData();
  form.set("file", options.file);
  form.set("source", options.source);
  form.set("name_property", options.nameProperty);
  form.set("code_property", options.codeProperty);
  if (options.parentCodeProperty) form.set("parent_code_property", options.parentCodeProperty);

  return fetchJson<{ data: ImportResult }>(`${API_BASE_URL}/v1/geography/${level}/import`, {
    method: "POST",
    body: form,
  }).then((response) => response.data);
}

/**
 * GeoJSON FeatureCollection URL consumed by MapLibre. The version parameter
 * changes after each mutation so the map reloads the data.
 */
export function geojsonUrl(level: GeoLevel, version: number): string {
  return `${levelUrl(level)}/geojson?v=${version}`;
}
