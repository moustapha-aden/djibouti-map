import type { LayerSpecification, StyleSpecification } from "@maplibre/maplibre-gl-style-spec";

import type { MapDisplaySettings } from "@/types/map";

import { addressingSources, addressLayers, streetLabelLayers, streetLayers, type AddressingOverlay } from "./addressingLayers";
import { buildBasemapLayers } from "./basemapLayers";
import { buildingLayers } from "./buildingLayers";
import { hideDuplicateBaseLabels } from "./duplicateLabels";
import { geographyLabelLayers, geographyLayers, geographySources, type GeographyOverlay } from "./geographyLayers";
import { facilityLayers, facilitySources, type FacilityOverlay } from "./infrastructureLayers";
import { HILLSHADE_LAYER, SKY, terrainSources, terrainSpecification } from "./terrainLayers";

/** Inserts layers below the first layer matching the predicate (or on top when none matches). */
function insertBelow(
  layers: LayerSpecification[],
  inserted: LayerSpecification[],
  isAnchor: (layer: LayerSpecification) => boolean,
): LayerSpecification[] {
  const anchor = layers.findIndex(isAnchor);
  const index = anchor === -1 ? layers.length : anchor;
  return [...layers.slice(0, index), ...inserted, ...layers.slice(index)];
}

const isLabel = (layer: LayerSpecification) => layer.type === "symbol";

/** Roads and labels must stay above the hillshade to remain readable. */
const isRoadOrLabel = (layer: LayerSpecification) =>
  isLabel(layer) || ("source-layer" in layer && layer["source-layer"] === "transportation");

/**
 * Builds the complete MapLibre style from the vector base style, the display
 * settings and the PostGIS data served by the Laravel API (administrative areas
 * and facilities). Pure function: MapView applies the result with
 * setStyle({ diff: true }), so only what changed is updated on the map.
 */
export function composeMapStyle(
  vectorStyle: StyleSpecification,
  settings: MapDisplaySettings,
  geography: GeographyOverlay,
  facilities: Omit<FacilityOverlay, "visible" | "categories" | "onImagery">,
): StyleSpecification {
  const basemap = buildBasemapLayers(vectorStyle, settings.basemap, settings.satelliteProvider);
  // In Djibouti-ville the platform names its streets and neighbourhoods: no base map duplicates.
  basemap.layers = hideDuplicateBaseLabels(basemap.layers, {
    streets: settings.addressing,
    neighbourhoods: geography.visibleLevels.neighborhood,
  });
  const onImagery = settings.basemap !== "standard";

  // Imagery already contains natural shading: hillshade only on the standard map.
  const withHillshade =
    settings.terrain && !onImagery ? insertBelow(basemap.layers, [HILLSHADE_LAYER], isRoadOrLabel) : basemap.layers;

  const facilityOverlay: FacilityOverlay = { ...facilities, ...settings.facilities, onImagery };
  const addressingOverlay: AddressingOverlay = { dataVersion: facilities.dataVersion, visible: settings.addressing, onImagery };

  const layers = [
    ...insertBelow(
      withHillshade,
      [
        ...buildingLayers({ extrude: settings.buildings3d, theme: onImagery ? "imagery" : "map" }),
        // Administrative areas above buildings, below labels.
        ...geographyLayers(geography),
        // Streets below the base map labels.
        ...streetLayers(addressingOverlay),
      ],
      isLabel,
    ),
    // Platform names above the base map labels: they win collisions, so they stay readable.
    ...streetLabelLayers(addressingOverlay),
    ...geographyLabelLayers(geography, onImagery),
    // Validated addresses, then facilities on top of everything so they stay visible and clickable.
    ...addressLayers(addressingOverlay),
    ...facilityLayers(facilityOverlay),
  ];

  const style: StyleSpecification = {
    version: 8,
    glyphs: vectorStyle.glyphs,
    sprite: vectorStyle.sprite,
    sources: {
      ...basemap.sources,
      ...(settings.terrain ? terrainSources() : {}),
      ...geographySources(geography),
      ...facilitySources(facilityOverlay),
      ...addressingSources(addressingOverlay),
    },
    layers,
  };

  if (settings.terrain) {
    style.terrain = terrainSpecification(settings.terrainExaggeration);
    style.sky = SKY;
  }

  return style;
}
