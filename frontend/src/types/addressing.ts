import type { AreaRef, Position } from "./geography";

export interface LineStringGeometry {
  type: "LineString";
  coordinates: Position[];
}

export interface MultiLineStringGeometry {
  type: "MultiLineString";
  coordinates: Position[][];
}

export type StreetGeometry = LineStringGeometry | MultiLineStringGeometry;

export type StreetStatus = "proposed" | "validated";
export type AddressStatus = "proposed" | "validated" | "rejected";

export interface Street {
  id: number;
  name: string;
  code: string;
  description: string | null;
  status: StreetStatus;
  status_label: string;
  source: string | null;
  has_geometry: boolean;
  geometry?: MultiLineStringGeometry;
  length_m?: number;
  addresses_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface StreetInput {
  name: string;
  code: string;
  description?: string | null;
  status?: StreetStatus;
  source?: string | null;
  /** Absent = unchanged, null = removed. Drawn on the map by hand or read from a GeoJSON file. */
  geometry?: StreetGeometry | null;
}

export interface Address {
  id: number;
  /** "12 bis Rue de Venise", null while number and street are unknown. */
  label: string | null;
  number: string | null;
  street: { id: number; name: string; code: string } | null;
  location: { longitude: number; latitude: number };
  status: AddressStatus;
  status_label: string;
  areas?: Partial<Record<"region" | "district" | "neighborhood", AreaRef | null>>;
  validated_at: string | null;
  updated_at: string | null;
  // Staff-only fields (author agent or manager).
  client_uuid?: string;
  accuracy_m?: number | null;
  notes?: string | null;
  rejection_reason?: string | null;
  has_photo?: boolean;
  surveyed_at?: string;
  surveyed_by?: { id: number; name: string } | null;
  validated_by?: { id: number; name: string } | null;
  can_edit?: boolean;
}

/** A field survey, as stored on the phone until it is sent. */
export interface SurveyDraft {
  client_uuid: string;
  street_id: number | null;
  number: string;
  longitude: number;
  latitude: number;
  accuracy_m: number | null;
  notes: string;
  surveyed_at: string;
  photo: Blob | null;
  /** Local state of the draft on the device. */
  sync: { state: "pending" } | { state: "sent"; addressId: number } | { state: "error"; message: string };
}
