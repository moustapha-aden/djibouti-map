import { API_BASE_URL } from "@/config/app";
import { fetchJson, sendJson } from "@/lib/http";
import type {
  FacilityCategory,
  FacilityDetails,
  FacilityPage,
  FacilityPayload,
  FacilitySummary,
} from "@/types/infrastructure";

const FACILITIES_URL = `${API_BASE_URL}/v1/facilities`;

export function listFacilities(
  filters: { q?: string; categories?: FacilityCategory[]; perPage?: number },
  signal: AbortSignal,
): Promise<FacilityPage> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  for (const category of filters.categories ?? []) params.append("category[]", category);
  params.set("per_page", String(filters.perPage ?? 100));

  return fetchJson<FacilityPage>(`${FACILITIES_URL}?${params}`, { signal, cache: "no-store" });
}

export function getFacility(id: number, signal: AbortSignal): Promise<FacilityDetails> {
  return fetchJson<{ data: FacilityDetails }>(`${FACILITIES_URL}/${id}`, { signal, cache: "no-store" }).then(
    (response) => response.data,
  );
}

export function createFacility(payload: FacilityPayload): Promise<FacilityDetails> {
  return sendJson<{ data: FacilityDetails }>(FACILITIES_URL, "POST", payload).then((response) => response.data);
}

export function updateFacility(id: number, payload: Partial<FacilityPayload>): Promise<FacilityDetails> {
  return sendJson<{ data: FacilityDetails }>(`${FACILITIES_URL}/${id}`, "PATCH", payload).then((response) => response.data);
}

export function deleteFacility(id: number): Promise<void> {
  return fetchJson<void>(`${FACILITIES_URL}/${id}`, { method: "DELETE" });
}

export function getFacilitySummary(signal: AbortSignal): Promise<FacilitySummary> {
  return fetchJson<{ data: FacilitySummary }>(`${FACILITIES_URL}/summary`, { signal, cache: "no-store" }).then(
    (response) => response.data,
  );
}

/** GeoJSON points consumed by MapLibre; the version changes after each mutation. */
export function facilitiesGeojsonUrl(version: number): string {
  return `${FACILITIES_URL}/geojson?v=${version}`;
}
