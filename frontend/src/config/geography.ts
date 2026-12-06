import type { DataStatus, GeoLevel } from "@/types/geography";
import type { SectionId } from "@/types/navigation";
import type { StatusTone } from "@/types/ui";

export interface GeoLevelConfig {
  level: GeoLevel;
  label: string;
  plural: string;
  /** API resource path, e.g. "regions". */
  endpoint: string;
  section: SectionId;
  parent: GeoLevel | null;
  child: GeoLevel | null;
  parentKey: "region_id" | "district_id" | null;
  /** Default property holding the parent code in imported GeoJSON files. */
  parentCodeProperty: string | null;
  /** Map colour, also used in lists and legends. */
  color: string;
}

export const GEO_LEVELS: Record<GeoLevel, GeoLevelConfig> = {
  region: {
    level: "region",
    label: "Région",
    plural: "Régions",
    endpoint: "regions",
    section: "regions",
    parent: null,
    child: "district",
    parentKey: null,
    parentCodeProperty: null,
    color: "#4aa3df",
  },
  district: {
    level: "district",
    label: "Commune",
    plural: "Communes",
    endpoint: "districts",
    section: "districts",
    parent: "region",
    child: "neighborhood",
    parentKey: "region_id",
    parentCodeProperty: "region_code",
    color: "#a371f7",
  },
  neighborhood: {
    level: "neighborhood",
    label: "Quartier",
    plural: "Quartiers",
    endpoint: "neighborhoods",
    section: "neighborhoods",
    parent: "district",
    child: null,
    parentKey: "district_id",
    parentCodeProperty: "district_code",
    color: "#2fbf9f",
  },
};

/** From the most specific to the most general: used to pick the clicked polygon. */
export const GEO_LEVELS_BY_PRECISION: readonly GeoLevel[] = ["neighborhood", "district", "region"];

export const DATA_STATUSES: Record<DataStatus, { label: string; tone: StatusTone }> = {
  official: { label: "Officielle", tone: "success" },
  imported: { label: "Importée", tone: "neutral" },
  pending: { label: "En attente de validation", tone: "warning" },
};

/**
 * Area pre-selected in the parent selects (filters and forms) while the user has not chosen one:
 * the Djibouti region. Matched by code; levels without an entry default to "none".
 */
export const DEFAULT_AREA_CODE: Partial<Record<GeoLevel, string>> = { region: "DJ-DJI" };
