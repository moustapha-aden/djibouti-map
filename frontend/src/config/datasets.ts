import type { GeoDataset, GeoLevel } from "@/types/geography";

/**
 * Expected geographic datasets. Files must contain verified data only;
 * an absent file is displayed as "missing data".
 */
export const GEO_DATASETS: Record<GeoLevel, GeoDataset> = {
  country: { level: "country", label: "Frontières nationales", path: "/geojson/country.geojson" },
  region: { level: "region", label: "Régions", path: "/geojson/regions.geojson" },
  district: { level: "district", label: "Districts", path: "/geojson/districts.geojson" },
  neighborhood: { level: "neighborhood", label: "Quartiers", path: "/geojson/neighborhoods.geojson" },
};
