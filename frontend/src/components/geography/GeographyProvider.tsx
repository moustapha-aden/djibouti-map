"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { GEO_LEVELS } from "@/config/geography";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import {
  GeographyContext,
  type AreaFormTarget,
  type FacilityFormTarget,
  type GeographyContextValue,
  type LngLat,
} from "@/hooks/useGeography";
import { getArea } from "@/services/geographyService";
import { getAddress } from "@/services/addressingService";
import { getFacility } from "@/services/infrastructureService";
import type { AreaDetails, AreaRef, AreaSelection, GeoLevel } from "@/types/geography";
import type { FacilityDetails } from "@/types/infrastructure";
import type { SectionId } from "@/types/navigation";

interface GeographyProviderProps {
  children: ReactNode;
  /** UI reaction to a selection (open the information panel, show the map on mobile…). */
  onSelect?: () => void;
  /** UI reaction when a section must be displayed (form, children list). */
  onNavigate?: (section: SectionId) => void;
}

/** `undefined` = not chosen yet (the default area is applied); `null` = all. */
const INITIAL_PARENT_FILTERS: Record<GeoLevel, number | null | undefined> = {
  region: undefined,
  district: undefined,
  neighborhood: undefined,
};

/**
 * Shared state of the territory data: selection (area or facility), data version,
 * explorer filters, open forms and map location picking.
 */
export function GeographyProvider({ children, onSelect, onNavigate }: GeographyProviderProps) {
  const [selection, setSelection] = useState<AreaSelection | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<number | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [fitRequest, setFitRequest] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);
  const [parentFilters, setParentFilters] = useState(INITIAL_PARENT_FILTERS);
  const [formTarget, setFormTarget] = useState<AreaFormTarget | null>(null);
  const [facilityForm, setFacilityForm] = useState<FacilityFormTarget | null>(null);
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [isDrawing, setDrawing] = useState(false);
  const pickCallback = useRef<((location: LngLat) => void) | null>(null);

  const areaLoader = useCallback(
    (signal: AbortSignal): Promise<AreaDetails | null> =>
      selection ? getArea(selection.level, selection.id, signal) : Promise.resolve(null),
    [selection],
  );
  const facilityLoader = useCallback(
    (signal: AbortSignal): Promise<FacilityDetails | null> =>
      selectedFacilityId !== null ? getFacility(selectedFacilityId, signal) : Promise.resolve(null),
    [selectedFacilityId],
  );
  // Refreshed after each change so the panel and the map framing stay accurate.
  const { state: selectedArea } = useAsync(areaLoader, dataVersion);
  const { state: selectedFacility } = useAsync(facilityLoader, dataVersion);
  const addressLoader = useCallback(
    (signal: AbortSignal) => (selectedAddressId !== null ? getAddress(selectedAddressId, signal) : Promise.resolve(null)),
    [selectedAddressId],
  );
  const { state: selectedAddress } = useAsync(addressLoader, dataVersion);

  const select = useCallback(
    (next: AreaSelection, options?: { fit?: boolean }) => {
      setSelectedFacilityId(null);
      setSelectedAddressId(null);
      setSelection((current) => (current?.level === next.level && current.id === next.id ? current : next));
      if (options?.fit ?? true) setFitRequest((value) => value + 1);
      onSelect?.();
    },
    [onSelect],
  );

  const selectFacility = useCallback(
    (id: number, options?: { fit?: boolean }) => {
      setSelection(null);
      setSelectedAddressId(null);
      setSelectedFacilityId(id);
      if (options?.fit ?? true) setFitRequest((value) => value + 1);
      onSelect?.();
    },
    [onSelect],
  );

  const selectAddress = useCallback(
    (id: number, options?: { fit?: boolean }) => {
      setSelection(null);
      setSelectedFacilityId(null);
      setSelectedAddressId(id);
      if (options?.fit ?? true) setFitRequest((value) => value + 1);
      onSelect?.();
    },
    [onSelect],
  );

  const clearSelection = useCallback(() => {
    setSelection(null);
    setSelectedFacilityId(null);
    setSelectedAddressId(null);
  }, []);
  const notifyDataChanged = useCallback(() => setDataVersion((value) => value + 1), []);

  const setParentFilter = useCallback((level: GeoLevel, parentId: number | null) => {
    setParentFilters((current) => ({ ...current, [level]: parentId }));
  }, []);

  const showChildren = useCallback(
    (area: AreaRef) => {
      const child = GEO_LEVELS[area.level].child;
      if (!child) return;
      setParentFilters((current) => ({ ...current, [child]: area.id }));
      setFormTarget(null);
      onNavigate?.(GEO_LEVELS[child].section);
    },
    [onNavigate],
  );

  // Forms only exist for users allowed to write (the API checks every request anyway).
  const { can } = useAuth();
  const canManage = can("manage_geography");

  const openForm = useCallback(
    (target: AreaFormTarget) => {
      if (!canManage) return;
      setFormTarget(target);
      onNavigate?.(GEO_LEVELS[target.level].section);
    },
    [canManage, onNavigate],
  );
  const closeForm = useCallback(() => setFormTarget(null), []);

  const openFacilityForm = useCallback(
    (target: FacilityFormTarget) => {
      if (!canManage) return;
      setFacilityForm(target);
      onNavigate?.("infrastructure");
    },
    [canManage, onNavigate],
  );
  const closeFacilityForm = useCallback(() => {
    setFacilityForm(null);
    pickCallback.current = null;
    setIsPickingLocation(false);
  }, []);

  const pickLocation = useCallback((onPick: (location: LngLat) => void) => {
    pickCallback.current = onPick;
    setIsPickingLocation(true);
  }, []);
  const cancelPickLocation = useCallback(() => {
    pickCallback.current = null;
    setIsPickingLocation(false);
  }, []);
  const resolvePickLocation = useCallback((location: LngLat) => {
    const callback = pickCallback.current;
    if (!callback) return false;
    pickCallback.current = null;
    setIsPickingLocation(false);
    callback(location);
    return true;
  }, []);

  const value = useMemo<GeographyContextValue>(
    () => ({
      selection,
      selectedArea,
      selectedFacilityId,
      selectedFacility,
      selectedAddressId,
      selectedAddress,
      fitRequest,
      dataVersion,
      parentFilters,
      // A form left open is hidden as soon as the permission is lost (logout, role change).
      formTarget: canManage ? formTarget : null,
      facilityForm: canManage ? facilityForm : null,
      isPickingLocation,
      isDrawing,
      setDrawing,
      select,
      selectFacility,
      selectAddress,
      clearSelection,
      notifyDataChanged,
      setParentFilter,
      showChildren,
      openForm,
      closeForm,
      openFacilityForm,
      closeFacilityForm,
      pickLocation,
      cancelPickLocation,
      resolvePickLocation,
    }),
    [
      selection,
      selectedArea,
      selectedFacilityId,
      selectedFacility,
      selectedAddressId,
      selectedAddress,
      fitRequest,
      dataVersion,
      parentFilters,
      formTarget,
      facilityForm,
      isPickingLocation,
      isDrawing,
      select,
      selectFacility,
      selectAddress,
      clearSelection,
      notifyDataChanged,
      setParentFilter,
      showChildren,
      openForm,
      closeForm,
      openFacilityForm,
      closeFacilityForm,
      pickLocation,
      cancelPickLocation,
      resolvePickLocation,
      canManage,
    ],
  );

  return <GeographyContext.Provider value={value}>{children}</GeographyContext.Provider>;
}
