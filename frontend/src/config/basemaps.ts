import type { BasemapId } from "@/types/map";

export interface BasemapDefinition {
  id: BasemapId;
  label: string;
  description: string;
}

export const BASEMAPS: readonly BasemapDefinition[] = [
  { id: "standard", label: "Standard", description: "Fond cartographique OpenStreetMap" },
  { id: "satellite", label: "Satellite", description: "Imagerie satellite et noms (lieux, quartiers, rues)" },
  { id: "hybrid", label: "Hybride", description: "Imagerie, routes, limites et tous les noms" },
];
