import type { MapMouseEvent } from "maplibre-gl";
import { useEffect, useState } from "react";

import { rafThrottle } from "@/lib/rafThrottle";

import { useMap } from "./useMap";

/** Geographic position under the mouse pointer, or null when the pointer is outside the map. */
export function useCursorPosition(): { lng: number; lat: number } | null {
  const { map } = useMap();
  const [position, setPosition] = useState<{ lng: number; lat: number } | null>(null);

  useEffect(() => {
    if (!map) return;

    const handleMove = rafThrottle((event: MapMouseEvent) => {
      setPosition({ lng: event.lngLat.lng, lat: event.lngLat.lat });
    });
    const handleOut = () => {
      handleMove.cancel();
      setPosition(null);
    };

    map.on("mousemove", handleMove);
    map.on("mouseout", handleOut);

    return () => {
      map.off("mousemove", handleMove);
      map.off("mouseout", handleOut);
      handleMove.cancel();
    };
  }, [map]);

  return map ? position : null;
}
