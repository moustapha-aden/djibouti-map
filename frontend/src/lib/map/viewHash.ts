/** URL hash parameter holding the shareable view: #map=zoom/lat/lng[/bearing[/pitch]]. */
export const VIEW_HASH_PARAM = "map";

export interface ViewState {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
}

/** Parses the MapLibre view hash; returns null when absent or invalid. */
export function parseViewHash(hash: string): ViewState | null {
  const value = new URLSearchParams(hash.replace(/^#/, "")).get(VIEW_HASH_PARAM);
  if (!value) return null;

  const [zoom, lat, lng, bearing = 0, pitch = 0] = value.split("/").map(Number);
  const isValid =
    [zoom, lat, lng, bearing, pitch].every(Number.isFinite) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  return isValid ? { center: [lng, lat], zoom, bearing, pitch } : null;
}
