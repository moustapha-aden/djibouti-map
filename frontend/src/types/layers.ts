import type { GeoLevel } from "./geography";

export type MapLayerId =
  | "boundaries"
  | "regions"
  | "districts"
  | "neighborhoods"
  | "roads"
  | "buildings"
  | "infrastructure";

/**
 * - geography: administrative areas managed in PostGIS (toggleable);
 * - basemap: drawn by the OpenStreetMap base map;
 * - facilities: public facilities managed in PostGIS (toggleable, by category);
 * - planned: not available yet.
 */
export type MapLayerSource =
  | { kind: "geography"; level: GeoLevel }
  | { kind: "facilities" }
  | { kind: "basemap" }
  | { kind: "planned" };

export interface MapLayerDefinition {
  id: MapLayerId;
  label: string;
  description: string;
  source: MapLayerSource;
}
