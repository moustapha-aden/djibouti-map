import type { StreetGeometry } from "@/types/addressing";
import type { AreaGeometry } from "@/types/geography";

export type GeometryExtraction = { ok: true; geometry: AreaGeometry } | { ok: false; error: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * Extracts the polygon of a GeoJSON document: a geometry, a Feature, or a
 * FeatureCollection with a single feature. Topology, coordinate system and
 * location are validated by the API (PostGIS).
 */
export function extractAreaGeometry(document: unknown): GeometryExtraction {
  if (!isRecord(document)) return { ok: false, error: "Le fichier ne contient pas d'objet GeoJSON." };

  let candidate: unknown = document;
  if (document.type === "FeatureCollection") {
    const features = Array.isArray(document.features) ? document.features : [];
    if (features.length !== 1) {
      return {
        ok: false,
        error: `La collection contient ${features.length} entités : une seule est attendue ici. Utilisez l'import pour charger plusieurs entités.`,
      };
    }
    candidate = features[0];
  }
  if (isRecord(candidate) && candidate.type === "Feature") candidate = candidate.geometry;

  if (!isRecord(candidate) || (candidate.type !== "Polygon" && candidate.type !== "MultiPolygon")) {
    const type = isRecord(candidate) ? String(candidate.type) : "aucune";
    return { ok: false, error: `Géométrie de type « ${type} » : Polygon ou MultiPolygon attendu.` };
  }
  if (!Array.isArray(candidate.coordinates)) return { ok: false, error: "Coordonnées manquantes." };

  return { ok: true, geometry: candidate as unknown as AreaGeometry };
}

/** Number of vertices, for a quick visual check before sending. */
export function countVertices(geometry: AreaGeometry): number {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.reduce((total, rings) => total + rings.reduce((sum, ring) => sum + ring.length, 0), 0);
}

export type StreetGeometryExtraction = { ok: true; geometry: StreetGeometry } | { ok: false; error: string };

/**
 * Extracts the line of a street from a GeoJSON document (geometry, Feature, or a
 * FeatureCollection with a single feature). Validated again by the API (PostGIS).
 */
export function extractStreetGeometry(document: unknown): StreetGeometryExtraction {
  if (!isRecord(document)) return { ok: false, error: "Le fichier ne contient pas d'objet GeoJSON." };

  let candidate: unknown = document;
  if (document.type === "FeatureCollection") {
    const features = Array.isArray(document.features) ? document.features : [];
    if (features.length !== 1) return { ok: false, error: `La collection contient ${features.length} entités : une seule rue est attendue.` };
    candidate = features[0];
  }
  if (isRecord(candidate) && candidate.type === "Feature") candidate = candidate.geometry;

  if (!isRecord(candidate) || (candidate.type !== "LineString" && candidate.type !== "MultiLineString")) {
    const type = isRecord(candidate) ? String(candidate.type) : "aucune";
    return { ok: false, error: `Géométrie de type « ${type} » : LineString ou MultiLineString attendu pour une rue.` };
  }
  if (!Array.isArray(candidate.coordinates)) return { ok: false, error: "Coordonnées manquantes." };

  return { ok: true, geometry: candidate as unknown as StreetGeometry };
}
