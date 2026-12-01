/** Formats WGS84 coordinates, e.g. "11.5890° N, 43.1450° E". */
export function formatCoordinates(lng: number, lat: number): string {
  const latitude = `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}`;
  const longitude = `${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "O"}`;
  return `${latitude}, ${longitude}`;
}
