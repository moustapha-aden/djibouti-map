export type GeoLevel = "region" | "district" | "neighborhood";

/** Provenance of an area: validated, imported from a file, or awaiting validation. */
export type DataStatus = "official" | "imported" | "pending";

export type Position = [number, number];

export interface PolygonGeometry {
  type: "Polygon";
  coordinates: Position[][];
}

export interface MultiPolygonGeometry {
  type: "MultiPolygon";
  coordinates: Position[][][];
}

export type AreaGeometry = PolygonGeometry | MultiPolygonGeometry;

export interface AreaRef {
  id: number;
  level: GeoLevel;
  name: string;
  code: string;
}

/** Shape returned by the Laravel API for every administrative level. */
export interface AdministrativeArea extends AreaRef {
  description: string | null;
  data_status: DataStatus;
  source: string | null;
  has_geometry: boolean;
  parent: AreaRef | null;
  /** Number of children (districts of a region, neighborhoods of a district); null for neighborhoods. */
  children_count: number | null;
  created_at: string;
  updated_at: string;
}

export interface AreaDetails extends AdministrativeArea {
  area_km2: number | null;
  /** [west, south, east, north] in WGS 84. */
  bbox: [number, number, number, number] | null;
  /** Known position [longitude, latitude] (e.g. OpenStreetMap place), even without boundary. */
  label_point?: [number, number] | null;
  geometry: MultiPolygonGeometry | null;
  /**
   * Districts and neighborhoods only: share (0–1) of the area lying inside its parent.
   * Null when either geometry is missing; absent for regions.
   */
  parent_coverage?: number | null;
}

export interface LevelSummary {
  total: number;
  with_geometry: number;
  by_status: Record<DataStatus, number>;
}

export type GeographySummary = Record<GeoLevel, LevelSummary>;

export interface SearchResult {
  id: number;
  level: GeoLevel;
  name: string;
  code: string;
  parent_name: string | null;
  has_geometry: boolean;
}

export interface AreaSelection {
  level: GeoLevel;
  id: number;
}

export interface AreaPayload {
  name: string;
  code: string;
  description: string | null;
  data_status: DataStatus;
  source: string | null;
  region_id?: number;
  district_id?: number;
  /** Omitted = unchanged, null = removed. */
  geometry?: AreaGeometry | null;
}

export interface ImportOptions {
  file: File;
  source: string;
  nameProperty: string;
  codeProperty: string;
  parentCodeProperty?: string;
}

export interface ImportResult {
  created: number;
  updated: number;
}
