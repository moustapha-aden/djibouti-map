import type { MapLayerDefinition } from "@/types/layers";

export const MAP_LAYERS: readonly MapLayerDefinition[] = [
  { id: "boundaries", label: "Frontières nationales", description: "Limites du territoire national", dataset: "country" },
  { id: "regions", label: "Régions", description: "Découpage régional", dataset: "region" },
  { id: "districts", label: "Districts", description: "Découpage en districts", dataset: "district" },
  { id: "neighborhoods", label: "Quartiers", description: "Quartiers de Djibouti-ville", dataset: "neighborhood" },
  { id: "roads", label: "Routes", description: "Réseau routier", dataset: null },
  { id: "buildings", label: "Bâtiments", description: "Emprises et hauteurs des bâtiments", dataset: null },
  { id: "infrastructure", label: "Infrastructures", description: "Équipements et services publics", dataset: null },
];
