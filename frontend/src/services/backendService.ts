import { API_BASE_URL } from "@/config/app";
import { fetchJson } from "@/lib/http";
import type { BackendStatus } from "@/types/api";

export function fetchBackendStatus(signal: AbortSignal): Promise<BackendStatus> {
  return fetchJson<BackendStatus>(`${API_BASE_URL}/v1/status`, { signal, cache: "no-store" });
}
