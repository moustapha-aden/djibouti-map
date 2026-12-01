/** Identifiers of the sources and layers added by the application (prefixed "dm-"). */
export const SOURCE_IDS = {
  satellite: "dm-satellite",
  terrainDem: "dm-terrain-dem",
  hillshadeDem: "dm-hillshade-dem",
} as const;

export const LAYER_IDS = {
  background: "dm-background",
  satellite: "dm-satellite",
  hillshade: "dm-hillshade",
  buildingFootprints: "dm-building-footprints",
  buildings3d: "dm-buildings-3d",
} as const;
