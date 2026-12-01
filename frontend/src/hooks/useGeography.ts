import { createContext, useContext } from "react";

import type { AsyncState } from "@/types/async";
import type { AreaDetails, AreaRef, AreaSelection, GeoLevel } from "@/types/geography";

/** Form currently displayed in a level's explorer. */
export type AreaFormTarget =
  | { level: GeoLevel; mode: "create" }
  | { level: GeoLevel; mode: "edit"; id: number }
  | { level: GeoLevel; mode: "import" };

export interface GeographyContextValue {
  selection: AreaSelection | null;
  /** Details (geometry, area, bbox) of the selected area. */
  selectedArea: AsyncState<AreaDetails | null>;
  /** Incremented when a request asks the map to frame the selection. */
  fitRequest: number;
  /** Incremented after every create / update / delete / import: lists and map reload. */
  dataVersion: number;
  /** Parent filter of the district and neighborhood explorers. */
  parentFilters: Record<GeoLevel, number | null>;
  formTarget: AreaFormTarget | null;

  select: (selection: AreaSelection, options?: { fit?: boolean }) => void;
  clearSelection: () => void;
  notifyDataChanged: () => void;
  setParentFilter: (level: GeoLevel, parentId: number | null) => void;
  /** Opens the explorer of the child level, filtered on this area. */
  showChildren: (area: AreaRef) => void;
  openForm: (target: AreaFormTarget) => void;
  closeForm: () => void;
}

export const GeographyContext = createContext<GeographyContextValue | null>(null);

export function useGeography(): GeographyContextValue {
  const value = useContext(GeographyContext);
  if (!value) throw new Error("useGeography must be used inside <GeographyProvider>.");
  return value;
}
