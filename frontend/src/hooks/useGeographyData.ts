import { useCallback, useEffect, useState } from "react";

import { getGeographySummary, listAreas, searchGeography } from "@/services/geographyService";
import type { GeoLevel } from "@/types/geography";

import { useAsync } from "./useAsync";
import { useGeography } from "./useGeography";

/** Coverage per level (totals, geometries, data status), refreshed after each change. */
export function useGeographySummary() {
  const { dataVersion } = useGeography();
  return useAsync(getGeographySummary, dataVersion);
}

/** Areas of a level, optionally filtered by text and parent; refreshed after each change. */
export function useAreaList(level: GeoLevel, filters: { q: string; parentId: number | null }) {
  const { dataVersion } = useGeography();
  const { q, parentId } = filters;
  const loader = useCallback((signal: AbortSignal) => listAreas(level, { q, parentId }, signal), [level, q, parentId]);
  return useAsync(loader, dataVersion);
}

export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

/** Cross-level search (debounced, at least 2 characters). */
export function useGeographySearch(query: string) {
  const debounced = useDebouncedValue(query.trim(), 250);
  const loader = useCallback(
    (signal: AbortSignal) => (debounced.length >= 2 ? searchGeography(debounced, signal) : Promise.resolve([])),
    [debounced],
  );
  return useAsync(loader);
}
