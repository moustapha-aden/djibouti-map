import type { BasemapId } from "@/types/map";

export interface BasemapDefinition {
  id: BasemapId;
  label: string;
  description: string;
}

export const BASEMAPS: readonly BasemapDefinition[] = [
  { id: "standard", label: "Standard", description: "Fond cartographique OpenStreetMap" },
  { id: "satellite", label: "Satellite", description: "Imagerie satellite" },
  { id: "hybrid", label: "Hybride", description: "Imagerie satellite, routes et noms de lieux" },
];
