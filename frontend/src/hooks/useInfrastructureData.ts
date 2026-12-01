import { useCallback } from "react";

import { getFacilitySummary, listFacilities } from "@/services/infrastructureService";
import type { FacilityCategory } from "@/types/infrastructure";

import { useAsync } from "./useAsync";
import { useGeography } from "./useGeography";
import { useDebouncedValue } from "./useGeographyData";

/** Facilities matching a search (debounced, at least 2 characters, 5 results). */
export function useFacilitySearch(query: string) {
  const debounced = useDebouncedValue(query.trim(), 250);
  const loader = useCallback(
    (signal: AbortSignal) =>
      debounced.length >= 2 ? listFacilities({ q: debounced, perPage: 5 }, signal).then((page) => page.data) : Promise.resolve([]),
    [debounced],
  );
  return useAsync(loader);
}

/** Facility counts per category and status, refreshed after each change. */
export function useFacilitySummary() {
  const { dataVersion } = useGeography();
  return useAsync(getFacilitySummary, dataVersion);
}

/** First page of facilities matching a text and categories; refreshed after each change. */
export function useFacilityList(filters: { q: string; categories: FacilityCategory[] }) {
  const { dataVersion } = useGeography();
  const { q } = filters;
  // Stable key: the array identity changes on every render.
  const categoriesKey = filters.categories.join(",");
  const loader = useCallback(
    (signal: AbortSignal) =>
      listFacilities({ q, categories: categoriesKey ? (categoriesKey.split(",") as FacilityCategory[]) : [] }, signal),
    [q, categoriesKey],
  );
  return useAsync(loader, dataVersion);
}
