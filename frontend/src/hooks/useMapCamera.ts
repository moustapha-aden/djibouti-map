import { useEffect, useState } from "react";

import { rafThrottle } from "@/lib/rafThrottle";
import type { MapCamera } from "@/types/map";

import { useMap } from "./useMap";

/** Live camera state (zoom, bearing, pitch, center), throttled to one update per frame. */
export function useMapCamera(): MapCamera | null {
  const { map } = useMap();
  const [camera, setCamera] = useState<MapCamera | null>(null);

  useEffect(() => {
    if (!map) return;

    const update = rafThrottle(() => {
      const { lng, lat } = map.getCenter();
      setCamera({ zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), center: { lng, lat } });
    });

    update();
    map.on("move", update);

    return () => {
      map.off("move", update);
      update.cancel();
    };
  }, [map]);

  return map ? camera : null;
}
