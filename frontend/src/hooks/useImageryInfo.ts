import { useEffect, useState } from "react";

import { satelliteProvider } from "@/config/mapSources";
import {
  fetchEsriImageryRecords,
  locationKey,
  rasterTileZoom,
  selectRecordForZoom,
} from "@/lib/imagery/esriMetadata";
import type { EsriImageryRecord, ImageryInfo } from "@/types/map";

import { useMap } from "./useMap";

/** Wait for the map to settle before looking up a new location. */
const SETTLE_DELAY_MS = 400;

interface View {
  lng: number;
  lat: number;
  zoom: number;
}

interface Lookup {
  key: string;
  records: EsriImageryRecord[] | null;
}

/**
 * Acquisition information of the imagery displayed at the map center, for the satellite
 * and hybrid base maps (null on the standard map). Esri dates are read from the provider's
 * metadata; fixed mosaics use the dates documented in the configuration.
 */
export function useImageryInfo(): ImageryInfo | null {
  const { map, settings } = useMap();
  const showsImagery = settings.basemap !== "standard";
  const provider = satelliteProvider(settings.satelliteProvider);
  const readsEsri = showsImagery && provider.acquisition.kind === "esri";

  const [view, setView] = useState<View | null>(null);
  const [lookup, setLookup] = useState<Lookup | null>(null);

  useEffect(() => {
    if (!map || !readsEsri) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const { lng, lat } = map.getCenter();
        setView({ lng, lat, zoom: map.getZoom() });
      }, SETTLE_DELAY_MS);
    };

    schedule();
    map.on("moveend", schedule);
    return () => {
      clearTimeout(timer);
      map.off("moveend", schedule);
    };
  }, [map, readsEsri]);

  const key = view ? locationKey(view.lng, view.lat) : null;
  const lng = view?.lng;
  const lat = view?.lat;

  useEffect(() => {
    if (!readsEsri || key === null || lng === undefined || lat === undefined) return;

    let current = true;
    fetchEsriImageryRecords(lng, lat)
      .then((records) => current && setLookup({ key, records }))
      .catch((error: unknown) => {
        console.warn("[imagery] Date de prise de vue indisponible", error);
        if (current) setLookup({ key, records: null });
      });
    return () => {
      current = false;
    };
    // lng/lat only matter through the rounded key (cached lookups).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readsEsri, key]);

  if (!showsImagery) return null;
  if (provider.acquisition.kind === "static") {
    return { kind: "static", title: provider.acquisition.title, detail: provider.acquisition.detail };
  }
  if (!view || !lookup) return { kind: "esri", status: "loading" };
  if (!lookup.records) return lookup.key === key ? { kind: "esri", status: "error" } : { kind: "esri", status: "loading" };

  const tileZoom = rasterTileZoom(view.zoom, provider.maxzoom);
  const selection = selectRecordForZoom(lookup.records, tileZoom);
  if (!selection) return { kind: "esri", status: "error" };

  return { kind: "esri", status: "ready", ...selection, tileZoom, updating: lookup.key !== key };
}
