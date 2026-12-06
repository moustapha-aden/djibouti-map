"use client";

import { LoaderCircle, LocateFixed } from "lucide-react";
import { LngLatBounds, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { useMap } from "@/hooks/useMap";
import { formatDistance } from "@/lib/routing";
import { accuracyCircle, currentPosition, ROUGH_ACCURACY, type DevicePosition } from "@/lib/geolocation";
import { cn } from "@/lib/cn";

/** Kept by MapView when the base map changes (prefix "dm-me"). */
const SOURCE = "dm-me-accuracy";
const LAYERS = ["dm-me-accuracy-fill", "dm-me-accuracy-line"] as const;

/** Blue dot with a white ring and a soft pulse, as in navigation apps. */
function dotElement(): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("aria-label", "Ma position");
  element.className = "relative size-5";
  element.innerHTML =
    '<span class="absolute inset-0 animate-ping rounded-full bg-[#1a73e8]/40"></span>' +
    '<span class="absolute inset-0 rounded-full border-[3px] border-white bg-[#1a73e8] shadow-md"></span>';
  return element;
}

/** "Ma position" control: centres the map on the device, with its accuracy circle. */
export function MyLocationButton() {
  const { map } = useMap();
  const [status, setStatus] = useState<"idle" | "locating" | "shown">("idle");
  const [message, setMessage] = useState<{ text: string; tone: "info" | "warning" | "error" } | null>(null);
  const marker = useRef<Marker | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showMessage = (text: string, tone: "info" | "warning" | "error") => {
    setMessage({ text, tone });
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setMessage(null), tone === "info" ? 4000 : 9000);
  };

  useEffect(
    () => () => {
      marker.current?.remove();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );

  const show = (position: DevicePosition) => {
    if (!map) return;
    const circle = accuracyCircle(position, position.accuracy);
    const source = map.getSource(SOURCE);
    if (source && "setData" in source) {
      (source as { setData: (data: unknown) => void }).setData(circle);
    } else {
      map.addSource(SOURCE, { type: "geojson", data: circle });
      const beforeId = map.getStyle().layers.find((layer) => layer.type === "symbol" && layer.id.startsWith("dm-"))?.id;
      map.addLayer({ id: LAYERS[0], type: "fill", source: SOURCE, paint: { "fill-color": "#1a73e8", "fill-opacity": 0.12 } }, beforeId);
      map.addLayer({ id: LAYERS[1], type: "line", source: SOURCE, paint: { "line-color": "#1a73e8", "line-opacity": 0.45, "line-width": 1 } }, beforeId);
    }

    marker.current?.remove();
    marker.current = new Marker({ element: dotElement() }).setLngLat([position.longitude, position.latitude]).addTo(map);

    // Precise: house level. Rough (computer): show the whole circle of uncertainty.
    if (position.accuracy <= 60) {
      map.flyTo({ center: [position.longitude, position.latitude], zoom: Math.max(map.getZoom(), 17) });
    } else {
      const bounds = circle.geometry.coordinates[0].reduce((box, point) => box.extend(point as [number, number]), new LngLatBounds());
      map.fitBounds(bounds, { padding: 60, maxZoom: 17 });
    }
  };

  const locate = async () => {
    setStatus("locating");
    setMessage(null);
    try {
      const position = await currentPosition();
      show(position);
      setStatus("shown");
      if (position.accuracy > ROUGH_ACCURACY) {
        showMessage(`Position approximative (± ${formatDistance(position.accuracy)}) : sur ordinateur, elle vient du Wi-Fi ou d'Internet.`, "warning");
      } else {
        showMessage(`Vous êtes ici (± ${Math.round(position.accuracy)} m).`, "info");
      }
    } catch (failure) {
      setStatus("idle");
      showMessage(failure instanceof Error ? failure.message : "Position indisponible.", "error");
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Ma position"
        title="Ma position"
        aria-pressed={status === "shown"}
        disabled={!map || status === "locating"}
        onClick={() => void locate()}
        className={cn(
          "inline-flex size-9 items-center justify-center transition-colors enabled:hover:bg-surface-hover disabled:opacity-60",
          status === "shown" ? "text-[#1a73e8]" : "text-muted enabled:hover:text-foreground",
        )}
      >
        {status === "locating" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LocateFixed className="size-4" aria-hidden />}
      </button>
      {(status === "locating" || message) && (
        <p
          role="status"
          className={cn(
            "absolute right-11 top-1/2 w-60 -translate-y-1/2 rounded-md border px-2.5 py-1.5 text-xs shadow-lg",
            message?.tone === "error"
              ? "border-danger/40 bg-surface text-danger"
              : message?.tone === "warning"
                ? "border-warning/40 bg-surface text-warning"
                : "border-border bg-surface text-foreground",
          )}
        >
          {status === "locating" ? "Recherche de votre position…" : message?.text}
        </p>
      )}
    </div>
  );
}
