import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";

import { VECTOR_SOURCE_ID, VECTOR_STYLE_URL } from "@/config/mapSources";
import { fetchJson } from "@/lib/http";

function isVectorStyle(value: unknown): value is StyleSpecification {
  if (typeof value !== "object" || value === null) return false;
  const style = value as Partial<StyleSpecification>;
  return (
    style.version === 8 &&
    Array.isArray(style.layers) &&
    typeof style.sources === "object" &&
    style.sources !== null &&
    VECTOR_SOURCE_ID in style.sources
  );
}

/** Loads the OpenMapTiles vector style that every base map is derived from. */
export async function loadVectorStyle(signal: AbortSignal): Promise<StyleSpecification> {
  const style = await fetchJson<unknown>(VECTOR_STYLE_URL, { signal });

  if (!isVectorStyle(style)) {
    throw new Error(`Le style ${VECTOR_STYLE_URL} n'est pas un style MapLibre OpenMapTiles valide.`);
  }

  return style;
}
