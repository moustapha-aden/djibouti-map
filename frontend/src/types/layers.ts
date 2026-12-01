import type { GeoLevel } from "./geography";

export type MapLayerId =
  | "boundaries"
  | "regions"
  | "districts"
  | "neighborhoods"
  | "roads"
  | "buildings"
  | "infrastructure";

export interface MapLayerDefinition {
  id: MapLayerId;
  label: string;
  description: string;
  /** Local GeoJSON dataset backing the layer, or null when the source is not connected yet. */
  dataset: GeoLevel | null;
}
