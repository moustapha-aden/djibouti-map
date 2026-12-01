"use client";

import dynamic from "next/dynamic";

import { useMap, useMapController } from "@/hooks/useMap";
import { useMapStyle } from "@/hooks/useMapStyle";
import type { MapLoadState } from "@/types/map";

import { MapStatusOverlay } from "./MapStatusOverlay";

// MapLibre requires browser APIs (WebGL, window): never rendered on the server.
const MapView = dynamic(() => import("./MapView").then((module) => module.MapView), { ssr: false });

/** Map area: MapLibre canvas plus its loading / error states. */
export function MapViewport() {
  const { loadState, mapKey } = useMap();
  const { retry, setLoadState } = useMapController();
  const { style, error: styleError, reload: reloadStyle } = useMapStyle();

  const displayedState: MapLoadState = styleError
    ? { status: "error", message: "Le style du fond cartographique n'a pas pu être chargé." }
    : loadState;

  const handleRetry = () => {
    if (styleError) reloadStyle();
    retry();
  };

  return (
    <div role="region" aria-label="Carte interactive de Djibouti" className="absolute inset-0 bg-canvas">
      {style && <MapView key={mapKey} style={style} />}
      <MapStatusOverlay
        loadState={displayedState}
        onRetry={handleRetry}
        onDismissWarning={() => setLoadState({ status: "ready" })}
      />
    </div>
  );
}
