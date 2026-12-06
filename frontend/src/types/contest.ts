import type { AreaGeometry, MultiPolygonGeometry, PolygonGeometry, Position } from "./geography";

/** Public configuration of the contest « Ma ville, mon patrimoine » (GET /v1/contest/config). */
export interface ContestConfig {
  /** No SMS is really sent: codes are shown in the banner at the top of the screen. */
  sms_simulated: boolean;
  /** Distance (metres) allowed outside one's sector when taking a photo. */
  gps_tolerance_m: number;
  max_photos_per_participant: number;
  judging_open: boolean;
  max_team_members: number;
  /** Younger participants need a parental consent. */
  majority_age: number;
  /** Version of the rules accepted at registration ("provisoire" until published). */
  rules_version: string;
}

/** SMS returned by the API in simulation mode instead of being sent. */
export interface SimulatedSms {
  /** Masked recipient, e.g. "+253 77 •• •• 56". */
  to: string;
  code: string;
}

export type ContestCityId = "djibouti" | "ali-sabieh" | "arta" | "dikhil" | "obock" | "tadjourah";

/* ---------- Territory and reference data (lot 1) ---------- */

export type SectorStatus = "draft" | "pending_commune" | "published";

/** Contest sector: hand-drawn working zone, not an administrative boundary. */
export interface Sector {
  id: number;
  code: string;
  name: string;
  city_id: number;
  district: { id: number; name: string } | null;
  capacity: number;
  status: SectorStatus;
  status_label: string;
  version: number;
  area_m2: number | null;
  /** Present on the detail (GET /contest/sectors/{id}), absent from the list. */
  geometry?: PolygonGeometry;
  updated_at: string | null;
}

export interface SectorInput {
  code: string;
  name: string;
  city_id: number;
  district_id: number | null;
  capacity: number;
  geometry: PolygonGeometry;
}

export interface SectorVersion {
  version: number;
  area_m2: number;
  author: string | null;
  created_at: string;
  geometry: PolygonGeometry;
}

export type ExclusionReason = "airport" | "port" | "military" | "other";

export interface ExcludedZone {
  id: number;
  name: string;
  reason: ExclusionReason;
  reason_label: string;
  /** Null: applies to every city. */
  city_id: number | null;
  area_m2: number | null;
  geometry: MultiPolygonGeometry;
  updated_at: string | null;
}

export interface ExcludedZoneInput {
  name: string;
  reason: ExclusionReason;
  city_id: number | null;
  geometry: AreaGeometry;
}

export interface SectorOverlap {
  kind: "sector" | "excluded_zone";
  sector: { id: number; code: string; name: string };
  other: { id: number; code: string | null; name: string };
  area_m2: number;
}

export interface ContestCity {
  id: number;
  name: string;
  region_id: number;
  region_name: string | null;
  registration_open: boolean;
  communes_count?: number;
  schools_count?: number;
  published_sectors_count?: number;
  /** Every sector, drafts included: contest staff only. */
  sectors_count?: number;
}

export interface ContestCommune {
  id: number;
  name: string;
}

export interface ContestSchool {
  id: number;
  name: string;
  city_id: number;
  district: { id: number; name: string } | null;
  facility_id: number | null;
  location: { longitude: number; latitude: number } | null;
  source: string | null;
}

export interface ContestSchoolInput {
  name?: string;
  city_id: number;
  district_id?: number | null;
  facility_id?: number | null;
  source?: string | null;
}

/** Education facility of the map (OpenStreetMap) not yet in the school list. */
export interface OsmSchoolCandidate {
  facility_id: number;
  name: string;
  subcategory: string | null;
  longitude: number;
  latitude: number;
}

export interface SchoolImportResult {
  created: number;
  skipped: number;
}

/** GeoJSON returned by /contest/sectors/geojson and /contest/excluded-zones/geojson. */
export interface ContestFeatureCollection {
  type: "FeatureCollection";
  features: { type: "Feature"; properties: Record<string, string | number | null>; geometry: AreaGeometry | null }[];
}

/* ---------- Participants (lot 2) ---------- */

export type GuardianConsentStatus = "not_required" | "pending" | "approved";

/** The participant's own space (GET /contest/me). */
export interface ParticipantProfile {
  phone: string | null;
  registered: boolean;
  participant: {
    first_name: string;
    last_name: string;
    birth_date: string;
    pseudonym: string;
    city: { id: number; name: string };
    school: { id: number; name: string } | null;
    minor: boolean;
    /** Masked: "+253 77 •• •• 21". */
    guardian_phone: string | null;
    guardian_consent_status: GuardianConsentStatus;
    guardian_consent_label: string;
    /** False while a parental consent is pending: no reservation possible. */
    can_participate: boolean;
  } | null;
  team: {
    id: number;
    name: string;
    invite_code: string;
    max_members: number;
    members: { name: string; is_me: boolean }[];
  } | null;
  reservation: { sector: { id: number; code: string; name: string }; by_team: boolean } | null;
}

export interface RegistrationInput {
  first_name: string;
  last_name: string;
  birth_date: string;
  city_id: number;
  school_id: number | null;
  rules_accepted: boolean;
  guardian_phone: string | null;
}

/** Published sector of the participant's city with its remaining places. */
export interface ReservableSectorProperties {
  id: number;
  code: string;
  name: string;
  district: string | null;
  capacity: number;
  remaining: number;
}

export interface ReservableSectors {
  type: "FeatureCollection";
  features: { type: "Feature"; properties: ReservableSectorProperties; geometry: PolygonGeometry | null }[];
}

/** Participant as seen by a referent (or an administrator) checking parental consents. */
export interface ReferentParticipant {
  id: number;
  pseudonym: string;
  first_name: string;
  last_name: string;
  age: number;
  city: string | null;
  school: { id: number; name: string } | null;
  minor: boolean;
  guardian_phone: string | null;
  guardian_consent_status: GuardianConsentStatus;
  guardian_consent_label: string;
  guardian_consent_method: string | null;
  registered_at: string | null;
}

/* ---------- Lot 3: photos ---------- */

export type SubmissionCategory = "monuments" | "places" | "crafts" | "festivities" | "oral-memory" | "place-names";
export type LocalLanguage = "so" | "aa" | "ar" | "fr";
export type PeopleDeclaration = "none" | "consent";
export type SubmissionStatus = "refused" | "submitted" | "validated" | "correction_requested" | "rejected" | "withdrawn";

/** A photo as its author sees it (« Mes envois »). */
export interface Submission {
  id: number;
  client_uuid: string;
  category: SubmissionCategory;
  category_label: string;
  title: string;
  local_name: string | null;
  local_language: LocalLanguage | null;
  story: string;
  people_declaration: PeopleDeclaration;
  status: SubmissionStatus;
  status_label: string;
  refusal_reason: string | null;
  withdrawn_reason: string | null;
  /** Reason and message of the moderation (photo to correct or rejected). */
  moderation?: { reason: string | null; message: string | null; needs_new_photo: boolean } | null;
  sector: { id: number; code: string; name: string } | null;
  revision: number;
  captured_at: string | null;
  received_at: string | null;
  accuracy_m: number | null;
  distance_to_sector_m: number | null;
  /** Private files, served to their author with the session cookie. */
  photo_url: string | null;
  thumbnail_url: string | null;
  created_at: string | null;
}

/** Text of a photo record, as typed on the capture page. */
export interface SubmissionFields {
  category: SubmissionCategory;
  title: string;
  local_name: string | null;
  local_language: LocalLanguage | null;
  story: string;
  people_declaration: PeopleDeclaration;
}

/** Position of the shot, measured on the phone. */
export interface ShotPosition {
  longitude: number;
  latitude: number;
  accuracy_m: number | null;
  captured_at: string;
}

/** Sector to photograph and excluded zones, kept on the phone for the offline checks. */
export interface ContestTerritory {
  sector: { id: number; code: string; name: string; version: number; geometry: PolygonGeometry } | null;
  excluded_zones: { name: string; geometry: AreaGeometry }[];
  gps_tolerance_m: number;
  max_photos: number;
  photos_counted: number;
}

/* ---------- Lot 4: moderation (the author is only a pseudonym) ---------- */

export type ModerationDecisionValue = "validated" | "correction_requested" | "rejected";

export interface ModerationReason {
  code: string;
  label: string;
  needs_new_photo: boolean;
  needs_message: boolean;
}

export interface ModerationReasons {
  correction_requested: ModerationReason[];
  rejected: ModerationReason[];
}

export interface ModerationChecks {
  distance_to_sector_m: number | null;
  gps_tolerance_respected: boolean | null;
  accuracy_m: number | null;
  accuracy_good: boolean | null;
  in_excluded_zone: boolean;
  duplicates: { id: number; title: string; pseudonym: string; distance_m: number; minutes_apart: number }[];
}

export interface ModerationItem {
  id: number;
  author: { pseudonym: string | null; minor: boolean };
  category: SubmissionCategory;
  category_label: string;
  title: string;
  local_name: string | null;
  local_language: LocalLanguage | null;
  local_language_label: string | null;
  story: string;
  people_declaration: PeopleDeclaration;
  people_declaration_label: string;
  status: SubmissionStatus;
  status_label: string;
  revision: number;
  sector: { id: number; code: string; name: string } | null;
  captured_at: string | null;
  received_at: string | null;
  photo_url: string | null;
  thumbnail_url: string | null;
  /** Detail only. */
  checks?: ModerationChecks;
  geometry?: { point: { type: "Point"; coordinates: Position } | null; sector: PolygonGeometry | null };
  history?: { revision: number; decision: ModerationDecisionValue; decision_label: string; reason: string | null; message: string | null; created_at: string }[];
}

export interface ModerationQueue {
  data: ModerationItem[];
  meta: { current_page: number; last_page: number; total: number; counts: Partial<Record<SubmissionStatus, number>> };
}

export interface ModerationDecisionInput {
  revision: number;
  decision: ModerationDecisionValue;
  reason_code: string | null;
  message: string | null;
}

/* ---------- Lot 5: jury (nothing about the author, not even the pseudonym) ---------- */

export interface JuryMarks {
  photo_quality: number;
  heritage_interest: number;
  story_quality: number;
}

export interface JuryPhoto {
  id: number;
  category: SubmissionCategory;
  category_label: string;
  title: string;
  local_name: string | null;
  local_language_label: string | null;
  story: string;
  sector: { code: string; name: string } | null;
  /** [longitude, latitude] of the shot. */
  position: Position | null;
  photo_url: string | null;
  thumbnail_url: string | null;
  my_score: (JuryMarks & { total: number; updated_at: string | null }) | null;
}

export interface JuryPhotoList {
  data: JuryPhoto[];
  meta: { scored: number; total: number; judging_open: boolean };
}

export interface JudgingProgress {
  total: number;
  minimum: number;
  below_minimum: number;
  judging_open: boolean;
  jurors: { id: number; name: string | null; is_active: boolean; scored: number }[];
}
