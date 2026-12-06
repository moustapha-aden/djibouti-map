import { createContext, useContext } from "react";

import type { Address } from "@/types/addressing";
import type { AsyncState } from "@/types/async";
import type { AreaDetails, AreaRef, AreaSelection, GeoLevel } from "@/types/geography";
import type { FacilityDetails } from "@/types/infrastructure";

/** Form currently displayed in a level's explorer. */
export type AreaFormTarget =
  | { level: GeoLevel; mode: "create" }
  | { level: GeoLevel; mode: "edit"; id: number }
  | { level: GeoLevel; mode: "import" };

/** Form currently displayed in the infrastructure explorer. */
export type FacilityFormTarget = { mode: "create" } | { mode: "edit"; id: number };

export interface LngLat {
  longitude: number;
  latitude: number;
}

export interface GeographyContextValue {
  /** Selected administrative area (exclusive with selectedFacilityId). */
  selection: AreaSelection | null;
  /** Details (geometry, area, bbox) of the selected area. */
  selectedArea: AsyncState<AreaDetails | null>;
  /** Selected facility (exclusive with selection). */
  selectedFacilityId: number | null;
  selectedFacility: AsyncState<FacilityDetails | null>;
  /** Selected address / house (exclusive with the area and facility selections). */
  selectedAddressId: number | null;
  selectedAddress: AsyncState<Address | null>;
  /** Incremented when a request asks the map to frame the selection. */
  fitRequest: number;
  /** Incremented after every create / update / delete / import: lists and map reload. */
  dataVersion: number;
  /** Parent filter of the district and neighborhood explorers. */
  /** `undefined` = not chosen yet (Djibouti is pre-selected); `null` = all. */
  parentFilters: Record<GeoLevel, number | null | undefined>;
  formTarget: AreaFormTarget | null;
  facilityForm: FacilityFormTarget | null;
  /** True while the next map click must provide a location (facility form). */
  isPickingLocation: boolean;
  /** True while a boundary is being drawn on the map: clicks no longer select anything. */
  isDrawing: boolean;

  select: (selection: AreaSelection, options?: { fit?: boolean }) => void;
  selectFacility: (id: number, options?: { fit?: boolean }) => void;
  selectAddress: (id: number, options?: { fit?: boolean }) => void;
  clearSelection: () => void;
  notifyDataChanged: () => void;
  setParentFilter: (level: GeoLevel, parentId: number | null) => void;
  /** Opens the explorer of the child level, filtered on this area. */
  showChildren: (area: AreaRef) => void;
  openForm: (target: AreaFormTarget) => void;
  closeForm: () => void;
  openFacilityForm: (target: FacilityFormTarget) => void;
  closeFacilityForm: () => void;
  /** Waits for the next map click; the callback receives its coordinates. */
  pickLocation: (onPick: (location: LngLat) => void) => void;
  cancelPickLocation: () => void;
  setDrawing: (drawing: boolean) => void;
  /** Called by the map bridge; returns true when the click was consumed by a pick. */
  resolvePickLocation: (location: LngLat) => boolean;
}

export const GeographyContext = createContext<GeographyContextValue | null>(null);

export function useGeography(): GeographyContextValue {
  const value = useContext(GeographyContext);
  if (!value) throw new Error("useGeography must be used inside <GeographyProvider>.");
  return value;
}
