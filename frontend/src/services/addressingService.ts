import { API_BASE_URL } from "@/config/app";
import { fetchJson, sendJson } from "@/lib/http";
import type { Address, AddressStatus, Street, StreetInput, SurveyDraft } from "@/types/addressing";
import type { Paginated } from "@/types/auth";

const STREETS_URL = `${API_BASE_URL}/v1/streets`;
const ADDRESSES_URL = `${API_BASE_URL}/v1/addresses`;

export function listStreets(filters: { q?: string; status?: string } = {}, signal?: AbortSignal): Promise<Street[]> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  return fetchJson<{ data: Street[] }>(`${STREETS_URL}?${params}`, { signal, cache: "no-store" }).then((response) => response.data);
}

export function createStreet(input: StreetInput): Promise<Street> {
  return sendJson<{ data: Street }>(STREETS_URL, "POST", input).then((response) => response.data);
}

export function updateStreet(id: number, input: Partial<StreetInput>): Promise<Street> {
  return sendJson<{ data: Street }>(`${STREETS_URL}/${id}`, "PATCH", input).then((response) => response.data);
}

export function deleteStreet(id: number): Promise<void> {
  return fetchJson<void>(`${STREETS_URL}/${id}`, { method: "DELETE" });
}

export function listAddresses(
  filters: { status?: AddressStatus | ""; street_id?: number; q?: string; mine?: boolean; page?: number } = {},
  signal?: AbortSignal,
): Promise<Paginated<Address>> {
  const params = new URLSearchParams({ per_page: "50", page: String(filters.page ?? 1) });
  if (filters.status) params.set("status", filters.status);
  if (filters.street_id) params.set("street_id", String(filters.street_id));
  if (filters.q) params.set("q", filters.q);
  if (filters.mine) params.set("mine", "1");
  return fetchJson<Paginated<Address>>(`${ADDRESSES_URL}?${params}`, { signal, cache: "no-store" });
}

/**
 * Sends a field survey (multipart, with the photo). Idempotent: the API recognises a
 * survey already received through its client_uuid and answers 200 instead of 201.
 */
/** One address: validated ones are public; proposals only for staff and their author. */
export function getAddress(id: number, signal?: AbortSignal): Promise<Address> {
  return fetchJson<{ data: Address }>(`${ADDRESSES_URL}/${id}`, { signal, cache: "no-store" }).then((response) => response.data);
}

export function sendSurvey(draft: SurveyDraft): Promise<Address> {
  const form = new FormData();
  form.set("client_uuid", draft.client_uuid);
  if (draft.street_id !== null) form.set("street_id", String(draft.street_id));
  if (draft.number.trim()) form.set("number", draft.number.trim());
  form.set("longitude", draft.longitude.toFixed(7));
  form.set("latitude", draft.latitude.toFixed(7));
  if (draft.accuracy_m !== null) form.set("accuracy_m", draft.accuracy_m.toFixed(1));
  if (draft.notes.trim()) form.set("notes", draft.notes.trim());
  form.set("surveyed_at", draft.surveyed_at);
  if (draft.photo) form.set("photo", draft.photo, `${draft.client_uuid}.jpg`);
  return fetchJson<{ data: Address }>(ADDRESSES_URL, { method: "POST", body: form }).then((response) => response.data);
}

export function updateAddress(id: number, changes: { street_id?: number | null; number?: string | null; notes?: string | null }): Promise<Address> {
  return sendJson<{ data: Address }>(`${ADDRESSES_URL}/${id}`, "PATCH", changes).then((response) => response.data);
}

export function validateAddress(id: number): Promise<Address> {
  return fetchJson<{ data: Address }>(`${ADDRESSES_URL}/${id}/validate`, { method: "POST" }).then((response) => response.data);
}

export function rejectAddress(id: number, reason: string): Promise<Address> {
  return sendJson<{ data: Address }>(`${ADDRESSES_URL}/${id}/reject`, "POST", { reason }).then((response) => response.data);
}

export function deleteAddress(id: number): Promise<void> {
  return fetchJson<void>(`${ADDRESSES_URL}/${id}`, { method: "DELETE" });
}

/** Staff-only photo; the browser sends the session cookie (same site). */
export function addressPhotoUrl(id: number): string {
  return `${ADDRESSES_URL}/${id}/photo`;
}

/** Public GeoJSON for the map; the version parameter forces a reload after changes. */
export function streetsGeojsonUrl(version: number): string {
  return `${STREETS_URL}/geojson?v=${version}`;
}

export function addressesGeojsonUrl(version: number): string {
  return `${ADDRESSES_URL}/geojson?v=${version}`;
}
