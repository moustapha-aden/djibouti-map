import type { AreaGeometry, PolygonGeometry } from "@/types/geography";
import type { ContestTerritory } from "@/types/contest";

/**
 * Position checks made on the phone before a photo is kept (offline included). They only
 * warn early: the server computes everything again (PostGIS, distance in metres) and decides.
 */

const EARTH_RADIUS_M = 6_371_008.8;

type Ring = number[][];

/** Ray casting on one ring (lng/lat). */
function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPolygon(lng: number, lat: number, rings: Ring[]): boolean {
  if (rings.length === 0 || !inRing(lng, lat, rings[0])) return false;
  return !rings.slice(1).some((hole) => inRing(lng, lat, hole));
}

function polygonsOf(geometry: AreaGeometry): Ring[][] {
  return geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
}

export function isInside(lng: number, lat: number, geometry: AreaGeometry): boolean {
  return polygonsOf(geometry).some((rings) => inPolygon(lng, lat, rings));
}

/**
 * Distance in metres from a point to the outline of a polygon (0 inside). Local
 * equirectangular projection: precise enough at the scale of a city sector.
 */
export function distanceToPolygonM(lng: number, lat: number, geometry: PolygonGeometry): number {
  if (isInside(lng, lat, geometry)) return 0;
  const cos = Math.cos((lat * Math.PI) / 180);
  const toXY = ([x, y]: number[]): [number, number] => [(((x - lng) * Math.PI) / 180) * EARTH_RADIUS_M * cos, (((y - lat) * Math.PI) / 180) * EARTH_RADIUS_M];
  let best = Infinity;
  for (const ring of geometry.coordinates) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, ay] = toXY(ring[i]);
      const [bx, by] = toXY(ring[i + 1]);
      const dx = bx - ax;
      const dy = by - ay;
      const length = dx * dx + dy * dy;
      const t = length === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best;
}

export type PositionCheck =
  | { ok: true; distance: number }
  | { ok: false; reason: "no_sector" | "excluded_zone" | "outside_sector" | "cap_reached"; message: string; distance: number | null };

/**
 * Same order as the server: reservation, excluded zones, distance to the sector, cap.
 * `queued` = photos still on the phone; null skips the cap (new shot of a correction).
 */
export function checkPosition(territory: ContestTerritory, lng: number, lat: number, queued: number | null = 0): PositionCheck {
  if (!territory.sector) {
    return { ok: false, reason: "no_sector", message: "Réserve d'abord un secteur (onglet « Carte des secteurs »).", distance: null };
  }
  const zone = territory.excluded_zones.find((candidate) => isInside(lng, lat, candidate.geometry));
  if (zone) {
    return { ok: false, reason: "excluded_zone", message: `Tu es dans une zone où les photos sont interdites (${zone.name}).`, distance: null };
  }
  const distance = distanceToPolygonM(lng, lat, territory.sector.geometry);
  if (distance > territory.gps_tolerance_m) {
    return {
      ok: false,
      reason: "outside_sector",
      message: `Tu es à environ ${Math.round(distance)} m de ton secteur ${territory.sector.code}. Rapproche-toi pour photographier.`,
      distance,
    };
  }
  if (queued !== null && territory.photos_counted + queued >= territory.max_photos) {
    return { ok: false, reason: "cap_reached", message: `Tu as atteint le maximum de ${territory.max_photos} photos.`, distance };
  }
  return { ok: true, distance };
}
