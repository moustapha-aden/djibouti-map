import type { ExpressionSpecification, FilterSpecification, LayerSpecification } from "@maplibre/maplibre-gl-style-spec";

/**
 * Area covered by the platform's own street and neighbourhood names (Djibouti-ville, same
 * bounding box as the OpenStreetMap imports): there, the base map's copies are hidden.
 */
const PLATFORM_NAMES_AREA = {
  type: "Polygon" as const,
  coordinates: [
    [
      [43.03, 11.5],
      [43.2, 11.5],
      [43.2, 11.63],
      [43.03, 11.63],
      [43.03, 11.5],
    ],
  ],
};

/** Base map layers naming streets (shields such as "RN-2" are kept). */
const STREET_NAME_LAYERS = new Set(["highway-name-path", "highway-name-minor", "highway-name-major"]);
/** Base map layer naming suburbs, quarters and neighbourhoods. */
const PLACE_NAME_LAYERS = new Set(["label_other"]);

function outsidePlatformArea(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== "symbol") return layer;
  // The base map (OpenFreeMap Liberty) uses expression filters, which can be combined with "all".
  const outside: ExpressionSpecification = ["!", ["within", PLATFORM_NAMES_AREA]];
  const filter = (layer.filter ? ["all", layer.filter as ExpressionSpecification, outside] : outside) as FilterSpecification;
  return { ...layer, filter };
}

/**
 * Hides, inside Djibouti-ville, the base map names that duplicate the platform's own
 * (streets when the addressing layer is shown, neighbourhoods when that layer is shown).
 * Outside the city, and when the platform layer is off, the base map names stay.
 */
export function hideDuplicateBaseLabels(
  layers: LayerSpecification[],
  options: { streets: boolean; neighbourhoods: boolean },
): LayerSpecification[] {
  if (!options.streets && !options.neighbourhoods) return layers;
  return layers.map((layer) =>
    (options.streets && STREET_NAME_LAYERS.has(layer.id)) || (options.neighbourhoods && PLACE_NAME_LAYERS.has(layer.id))
      ? outsidePlatformArea(layer)
      : layer,
  );
}
