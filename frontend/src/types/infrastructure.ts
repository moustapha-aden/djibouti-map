import type { AreaRef, DataStatus, GeoLevel } from "./geography";

export type FacilityCategory =
  | "education"
  | "health"
  | "administration"
  | "security"
  | "worship"
  | "transport"
  | "utilities"
  | "sport_culture";

export interface Facility {
  id: number;
  /** Null when the source has no name (never invented). */
  name: string | null;
  category: FacilityCategory;
  subcategory: string | null;
  description: string | null;
  address: string | null;
  location: { longitude: number; latitude: number };
  data_status: DataStatus;
  source: string | null;
  /** Identifier in the source dataset, e.g. "osm:node/123". */
  external_ref: string | null;
  metadata: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface FacilityDetails extends Facility {
  /** Administrative areas containing the facility, computed by PostGIS. */
  areas: Record<GeoLevel, Pick<AreaRef, "id" | "name" | "code"> | null>;
}

export interface FacilityPage {
  data: Facility[];
  meta: { total: number; per_page: number; current_page: number; last_page: number };
}

export interface FacilitySummary {
  total: number;
  by_category: Record<FacilityCategory, number>;
  by_status: Record<DataStatus, number>;
}

export interface FacilityPayload {
  name: string;
  category: FacilityCategory;
  subcategory: string | null;
  description: string | null;
  address: string | null;
  data_status: DataStatus;
  source: string | null;
  longitude?: number;
  latitude?: number;
}
