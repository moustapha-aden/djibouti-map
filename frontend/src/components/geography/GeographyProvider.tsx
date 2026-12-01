"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";

import { GEO_LEVELS } from "@/config/geography";
import { useAsync } from "@/hooks/useAsync";
import { GeographyContext, type AreaFormTarget, type GeographyContextValue } from "@/hooks/useGeography";
import { getArea } from "@/services/geographyService";
import type { AreaDetails, AreaRef, AreaSelection, GeoLevel } from "@/types/geography";

interface GeographyProviderProps {
  children: ReactNode;
  /** UI reaction to a selection (open the information panel, show the map on mobile…). */
  onSelect?: (selection: AreaSelection) => void;
  /** UI reaction when a level's explorer must be displayed (form, children list). */
  onNavigateToLevel?: (level: GeoLevel) => void;
}

const NO_PARENT_FILTERS: Record<GeoLevel, number | null> = { region: null, district: null, neighborhood: null };

/** Shared state of the administrative geography: selection, data version, explorer filters and forms. */
export function GeographyProvider({ children, onSelect, onNavigateToLevel }: GeographyProviderProps) {
  const [selection, setSelection] = useState<AreaSelection | null>(null);
  const [fitRequest, setFitRequest] = useState(0);
  const [dataVersion, setDataVersion] = useState(0);
  const [parentFilters, setParentFilters] = useState(NO_PARENT_FILTERS);
  const [formTarget, setFormTarget] = useState<AreaFormTarget | null>(null);

  const detailsLoader = useCallback(
    (signal: AbortSignal): Promise<AreaDetails | null> =>
      selection ? getArea(selection.level, selection.id, signal) : Promise.resolve(null),
    [selection],
  );
  // Refreshed after each change so the panel and the map framing stay accurate.
  const { state: selectedArea } = useAsync(detailsLoader, dataVersion);

  const select = useCallback(
    (next: AreaSelection, options?: { fit?: boolean }) => {
      setSelection((current) => (current?.level === next.level && current.id === next.id ? current : next));
      if (options?.fit ?? true) setFitRequest((value) => value + 1);
      onSelect?.(next);
    },
    [onSelect],
  );

  const clearSelection = useCallback(() => setSelection(null), []);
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
      onNavigateToLevel?.(child);
    },
    [onNavigateToLevel],
  );

  const openForm = useCallback(
    (target: AreaFormTarget) => {
      setFormTarget(target);
      onNavigateToLevel?.(target.level);
    },
    [onNavigateToLevel],
  );
  const closeForm = useCallback(() => setFormTarget(null), []);

  const value = useMemo<GeographyContextValue>(
    () => ({
      selection,
      selectedArea,
      fitRequest,
      dataVersion,
      parentFilters,
      formTarget,
      select,
      clearSelection,
      notifyDataChanged,
      setParentFilter,
      showChildren,
      openForm,
      closeForm,
    }),
    [
      selection,
      selectedArea,
      fitRequest,
      dataVersion,
      parentFilters,
      formTarget,
      select,
      clearSelection,
      notifyDataChanged,
      setParentFilter,
      showChildren,
      openForm,
      closeForm,
    ],
  );

  return <GeographyContext.Provider value={value}>{children}</GeographyContext.Provider>;
}
