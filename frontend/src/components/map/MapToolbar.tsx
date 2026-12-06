import { MapPin, Maximize, Minus, Navigation2, Plus } from "lucide-react";

import { IconButton } from "@/components/ui/IconButton";
import { useMapCamera } from "@/hooks/useMapCamera";
import { useMapNavigation } from "@/hooks/useMapNavigation";

import { MyLocationButton } from "./MyLocationButton";

/** Floating navigation controls: zoom, north reset, my position and Djibouti views. */
export function MapToolbar() {
  const navigation = useMapNavigation();
  const camera = useMapCamera();
  const bearing = camera?.bearing ?? 0;

  return (
    <div role="toolbar" aria-label="Navigation cartographique" className="absolute right-3 top-3 z-10 flex flex-col gap-2">
      <div className="flex flex-col rounded-lg border border-border bg-surface/95 shadow-lg backdrop-blur">
        <IconButton label="Zoom avant" icon={Plus} disabled={!navigation} onClick={navigation?.zoomIn} />
        <IconButton label="Zoom arrière" icon={Minus} disabled={!navigation} onClick={navigation?.zoomOut} />
        <button
          type="button"
          aria-label="Réorienter vers le nord"
          title="Réorienter vers le nord (Maj + glisser pour pivoter)"
          disabled={!navigation}
          onClick={navigation?.resetNorth}
          className="inline-flex size-9 items-center justify-center text-muted transition-colors enabled:hover:bg-surface-hover enabled:hover:text-foreground disabled:opacity-40"
        >
          <Navigation2
            className="size-4 text-accent transition-transform"
            style={{ transform: `rotate(${-bearing}deg)` }}
            aria-hidden
          />
        </button>
        <MyLocationButton />
      </div>

      <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface/95 shadow-lg backdrop-blur">
        <IconButton label="Djibouti-ville" icon={MapPin} disabled={!navigation} onClick={navigation?.goToCity} />
        <IconButton
          label="Vue d'ensemble de Djibouti"
          icon={Maximize}
          disabled={!navigation}
          onClick={navigation?.goToCountry}
        />
      </div>
    </div>
  );
}
