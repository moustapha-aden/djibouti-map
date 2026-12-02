import type { MapLayerDefinition } from "@/types/layers";

export const MAP_LAYERS: readonly MapLayerDefinition[] = [
  { id: "regions", label: "Régions", description: "Limites régionales (PostGIS)", source: { kind: "geography", level: "region" } },
  { id: "districts", label: "Districts", description: "Limites des districts (PostGIS)", source: { kind: "geography", level: "district" } },
  { id: "neighborhoods", label: "Quartiers", description: "Limites des quartiers (PostGIS)", source: { kind: "geography", level: "neighborhood" } },
  { id: "boundaries", label: "Frontières nationales", description: "OpenStreetMap, via le fond de carte", source: { kind: "basemap" } },
  { id: "roads", label: "Routes", description: "OpenStreetMap, via le fond de carte", source: { kind: "basemap" } },
  { id: "buildings", label: "Bâtiments", description: "OpenStreetMap — réglage 3D dans « Style de carte »", source: { kind: "basemap" } },
  { id: "infrastructure", label: "Infrastructures", description: "Équipements publics (PostGIS)", source: { kind: "facilities" } },
  { id: "addressing", label: "Adressage", description: "Rues et adresses validées (relevés de terrain)", source: { kind: "addressing" } },
];
