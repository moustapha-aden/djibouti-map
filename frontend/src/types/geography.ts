export type GeoLevel = "country" | "region" | "district" | "neighborhood";

export interface GeoDataset {
  level: GeoLevel;
  label: string;
  /** Public URL of the GeoJSON file (served from /public). */
  path: string;
}

/**
 * Availability of a geographic dataset. Missing or empty files are reported
 * as such: no geometry is ever generated to fill the gap.
 */
export type DatasetAvailability =
  | { status: "available"; featureCount: number }
  | { status: "missing"; reason: "not-found" | "empty" }
  | { status: "invalid"; message: string };

export type DatasetAvailabilityMap = Record<GeoLevel, DatasetAvailability>;
