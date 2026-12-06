/**
 * Routes ("m'y conduire") computed by the public OpenStreetMap routing servers of FOSSGIS
 * (OSRM, the ones used by openstreetmap.org): free, no key, fair use. The start position and
 * the destination are sent to that service. Bus routes cannot be computed: Djibouti's bus
 * lines are not available as open data (no GTFS), so the bus mode only opens Google Maps.
 */

export type TravelMode = "car" | "foot" | "bus";

export interface LonLat {
  longitude: number;
  latitude: number;
}

export interface RouteStep {
  instruction: string;
  distance: number;
}

export interface Route {
  /** Metres. */
  distance: number;
  /** Seconds. */
  duration: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  steps: RouteStep[];
}

const ROUTER_URL = "https://routing.openstreetmap.de";

interface OsrmStep {
  distance: number;
  name: string;
  maneuver: { type: string; modifier?: string; exit?: number };
}

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: { distance: number; duration: number; geometry: Route["geometry"]; legs: { steps: OsrmStep[] }[] }[];
}

const DIRECTIONS: Record<string, string> = {
  left: "à gauche",
  right: "à droite",
  "slight left": "légèrement à gauche",
  "slight right": "légèrement à droite",
  "sharp left": "franchement à gauche",
  "sharp right": "franchement à droite",
  straight: "tout droit",
  uturn: "demi-tour",
};

/** Street names often read "Avenue 19 / جادة 19": keep the French part. */
export function frenchName(name: string): string {
  const latin = name.split(/\s*\/\s*|[؀-ۿ]/u)[0]?.trim() ?? "";
  return latin || name.trim();
}

/** French sentence for one OSRM manoeuvre. */
export function instruction(step: OsrmStep): string {
  const { type, modifier, exit } = step.maneuver;
  const name = step.name ? frenchName(step.name) : "";
  const onto = name ? ` sur ${name}` : "";
  const direction = modifier ? DIRECTIONS[modifier] ?? "" : "";

  switch (type) {
    case "depart":
      return `Partez${name ? ` par ${name}` : ""}`;
    case "arrive":
      return "Vous êtes arrivé à destination";
    case "roundabout":
    case "rotary":
      return exit ? `Au rond-point, prenez la ${exit}${exit === 1 ? "re" : "e"} sortie${onto}` : `Traversez le rond-point${onto}`;
    case "continue":
    case "new name":
      return `Continuez ${direction === "tout droit" || !direction ? "tout droit" : direction}${onto}`;
    default:
      if (modifier === "uturn") return `Faites demi-tour${onto}`;
      if (modifier === "straight") return `Continuez tout droit${onto}`;
      return `Tournez ${direction || "légèrement"}${onto}`;
  }
}

/** Car or walking route between two points. */
export async function fetchRoute(mode: "car" | "foot", from: LonLat, to: LonLat, signal?: AbortSignal): Promise<Route> {
  const coordinates = `${from.longitude.toFixed(6)},${from.latitude.toFixed(6)};${to.longitude.toFixed(6)},${to.latitude.toFixed(6)}`;
  const url = `${ROUTER_URL}/routed-${mode}/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=true`;

  let response: Response;
  try {
    response = await fetch(url, { signal, credentials: "omit" });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Service d'itinéraire injoignable : vérifiez la connexion internet.");
  }
  if (response.status === 429) throw new Error("Service d'itinéraire saturé : réessayez dans un instant.");
  const data = (await response.json().catch(() => null)) as OsrmResponse | null;
  const route = data?.routes?.[0];
  if (!response.ok || data?.code !== "Ok" || !route) {
    throw new Error(data?.code === "NoRoute" ? "Aucun chemin trouvé entre ces deux points." : "Itinéraire indisponible pour le moment.");
  }

  return {
    distance: route.distance,
    duration: route.duration,
    geometry: route.geometry,
    steps: route.legs.flatMap((leg) => leg.steps).map((step) => ({ instruction: instruction(step), distance: step.distance })),
  };
}

/** Google Maps directions (voice guidance on the phone). The start is the phone's position. */
export function googleMapsDirectionsUrl(mode: TravelMode, to: LonLat): string {
  const travelmode = mode === "car" ? "driving" : mode === "foot" ? "walking" : "transit";
  return `https://www.google.com/maps/dir/?api=1&destination=${to.latitude.toFixed(6)},${to.longitude.toFixed(6)}&travelmode=${travelmode}`;
}

export function formatDistance(metres: number): string {
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}
