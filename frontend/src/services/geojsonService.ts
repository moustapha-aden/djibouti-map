import { GEO_DATASETS } from "@/config/datasets";
import { fetchJson, HttpError, isAbortError, toError } from "@/lib/http";
import type {
  DatasetAvailability,
  DatasetAvailabilityMap,
  GeoDataset,
  GeoLevel,
} from "@/types/geography";

interface FeatureCollectionShape {
  type: "FeatureCollection";
  features: unknown[];
}

function isFeatureCollection(value: unknown): value is FeatureCollectionShape {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "FeatureCollection" &&
    Array.isArray((value as { features?: unknown }).features)
  );
}

/**
 * Checks a static GeoJSON dataset from /public/geojson.
 * Temporary source until the Laravel API serves administered geometries.
 */
export async function checkDatasetAvailability(
  dataset: GeoDataset,
  signal: AbortSignal,
): Promise<DatasetAvailability> {
  let payload: unknown;

  try {
    payload = await fetchJson<unknown>(dataset.path, { signal });
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (error instanceof HttpError && error.status === 404) {
      return { status: "missing", reason: "not-found" };
    }
    return { status: "invalid", message: toError(error).message };
  }

  if (!isFeatureCollection(payload)) {
    return { status: "invalid", message: "Le fichier n'est pas une FeatureCollection GeoJSON." };
  }

  if (payload.features.length === 0) {
    return { status: "missing", reason: "empty" };
  }

  return { status: "available", featureCount: payload.features.length };
}

export async function checkAllDatasets(signal: AbortSignal): Promise<DatasetAvailabilityMap> {
  const entries = await Promise.all(
    Object.values(GEO_DATASETS).map(
      async (dataset) => [dataset.level, await checkDatasetAvailability(dataset, signal)] as const,
    ),
  );

  return Object.fromEntries(entries) as Record<GeoLevel, DatasetAvailability>;
}
