"use client";

import { Bus, Car, ExternalLink, Footprints, Hand, LocateFixed, Navigation, X } from "lucide-react";
import { LngLatBounds, Marker } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import { cn } from "@/lib/cn";
import { currentPosition, ROUGH_ACCURACY } from "@/lib/geolocation";
import { fetchRoute, formatDistance, formatDuration, googleMapsDirectionsUrl, type LonLat, type Route, type TravelMode } from "@/lib/routing";

/** Kept by MapView when the base map changes (prefix "dm-route"). */
const ROUTE_SOURCE = "dm-route";
/** Off-road ends: from the start point to the road, from the road to the destination. */
const CONNECTOR_SOURCE = "dm-route-connectors";
const ROUTE_LAYERS = ["dm-route-connectors", "dm-route-casing", "dm-route-line", "dm-route-dots"] as const;

/** Google Maps-like palette: route blue with a darker outline. */
const ROUTE_BLUE = "#1a73e8";
const ROUTE_OUTLINE = "#0b57d0";
/** Line width grows with the zoom, like navigation apps. */
const width = (min: number, max: number) => ["interpolate", ["exponential", 1.5], ["zoom"], 12, min, 18, max] as unknown as number;

const MODES: { id: TravelMode; label: string; icon: typeof Car }[] = [
  { id: "car", label: "Voiture", icon: Car },
  { id: "foot", label: "À pied", icon: Footprints },
  { id: "bus", label: "Bus", icon: Bus },
];

/** Start: white dot ringed in blue (as in navigation apps). */
function startElement(): HTMLElement {
  const element = document.createElement("div");
  element.className = "size-[18px] rounded-full border-[4px] border-[#0b57d0] bg-white shadow-md";
  element.setAttribute("aria-label", "Départ");
  return element;
}

/** Destination: red map pin (anchored by its tip). */
function destinationElement(): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("aria-label", "Arrivée");
  element.innerHTML =
    '<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">' +
    '<path d="M15 0C6.7 0 0 6.6 0 14.8 0 25.9 15 40 15 40s15-14.1 15-25.2C30 6.6 23.3 0 15 0z" fill="#ea4335"/>' +
    '<circle cx="15" cy="14.5" r="5.5" fill="#a50e0e"/></svg>';
  return element;
}

/** "5 min · 1,2 km" bubble placed on the route. */
function durationElement(text: string): HTMLElement {
  const element = document.createElement("div");
  element.className =
    "whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#0b57d0] shadow-[0_2px_8px_rgba(0,0,0,0.3)]";
  element.textContent = text;
  return element;
}

/**
 * "Itinéraire" of a house, facility or neighbourhood: car or walking route drawn on the map
 * (distance, time, steps), and Google Maps for voice guidance (also the only option by bus).
 */
export function DirectionsPanel({ destination, name }: { destination: LonLat; name: string }) {
  const { map } = useMap();
  const { pickLocation, cancelPickLocation, isPickingLocation } = useGeography();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<TravelMode>("car");
  const [start, setStart] = useState<LonLat | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Precision (metres) of the GPS start; null when the start was placed on the map. */
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const startMovedRef = useRef<(location: LonLat) => void>(() => undefined);
  const markers = useRef<Marker[]>([]);

  const clearMap = useCallback(() => {
    markers.current.forEach((marker) => marker.remove());
    markers.current = [];
    if (!map) return;
    ROUTE_LAYERS.forEach((id) => map.getLayer(id) && map.removeLayer(id));
    [ROUTE_SOURCE, CONNECTOR_SOURCE].forEach((id) => map.getSource(id) && map.removeSource(id));
  }, [map]);

  // Leaving the record (another selection, panel closed) removes the route.
  useEffect(() => () => clearMap(), [clearMap]);

  const draw = useCallback(
    (computed: Route, from: LonLat, travel: "car" | "foot") => {
      if (!map) return;
      clearMap();
      const line = computed.geometry.coordinates;
      const first = line[0];
      const last = line[line.length - 1];
      // Below the platform's labels, above roads and buildings.
      const beforeId = map.getStyle().layers.find((layer) => layer.type === "symbol" && layer.id.startsWith("dm-"))?.id;
      const round = { "line-join": "round", "line-cap": "round" } as const;

      map.addSource(ROUTE_SOURCE, { type: "geojson", data: { type: "Feature", properties: {}, geometry: computed.geometry } });
      map.addSource(CONNECTOR_SOURCE, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            [[from.longitude, from.latitude], first],
            [last, [destination.longitude, destination.latitude]],
          ].map((coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } })),
        },
      });

      // Off-road ends: light dotted line, as in Google Maps.
      map.addLayer(
        { id: "dm-route-connectors", type: "line", source: CONNECTOR_SOURCE, layout: round, paint: { "line-color": "#7aa7f0", "line-width": width(2, 5), "line-dasharray": [0, 2] } },
        beforeId,
      );
      if (travel === "car") {
        map.addLayer(
          { id: "dm-route-casing", type: "line", source: ROUTE_SOURCE, layout: round, paint: { "line-color": ROUTE_OUTLINE, "line-width": width(7, 16) } },
          beforeId,
        );
        map.addLayer(
          { id: "dm-route-line", type: "line", source: ROUTE_SOURCE, layout: round, paint: { "line-color": ROUTE_BLUE, "line-width": width(4.5, 11) } },
          beforeId,
        );
      } else {
        // Walking: a chain of round blue dots (zero-length dashes with round caps).
        map.addLayer(
          { id: "dm-route-dots", type: "line", source: ROUTE_SOURCE, layout: round, paint: { "line-color": ROUTE_OUTLINE, "line-width": width(6, 13), "line-dasharray": [0, 1.9] } },
          beforeId,
        );
      }

      const middle = line[Math.floor(line.length / 2)];
      // The start can be dragged to correct an imprecise position: the route is recomputed.
      const startMarker = new Marker({ element: startElement(), draggable: true }).setLngLat([from.longitude, from.latitude]).addTo(map);
      startMarker.on("dragend", () => {
        const { lng, lat } = startMarker.getLngLat();
        startMovedRef.current({ longitude: lng, latitude: lat });
      });
      markers.current = [
        startMarker,
        new Marker({ element: destinationElement(), anchor: "bottom" }).setLngLat([destination.longitude, destination.latitude]).addTo(map),
        new Marker({ element: durationElement(`${formatDuration(computed.duration)} · ${formatDistance(computed.distance)}`), anchor: "bottom", offset: [0, -10] })
          .setLngLat(middle)
          .addTo(map),
      ];

      const bounds = [...line, [from.longitude, from.latitude], [destination.longitude, destination.latitude]].reduce(
        (box, point) => box.extend(point as [number, number]),
        new LngLatBounds(),
      );
      map.fitBounds(bounds, { padding: { top: 80, bottom: 80, left: 60, right: 60 }, maxZoom: 17.5 });
    },
    [map, clearMap, destination],
  );

  const compute = useCallback(
    async (travel: TravelMode, from: LonLat) => {
      if (travel === "bus") return;
      setLoading(true);
      setError(null);
      try {
        const computed = await fetchRoute(travel, from, destination);
        setRoute(computed);
        draw(computed, from, travel);
      } catch (failure) {
        setRoute(null);
        clearMap();
        setError(failure instanceof Error ? failure.message : "Itinéraire indisponible.");
      } finally {
        setLoading(false);
      }
    },
    [destination, draw, clearMap],
  );

  // Start marker dragged on the map: new start, route recomputed in the current mode.
  useEffect(() => {
    startMovedRef.current = (location: LonLat) => {
      setStart(location);
      setAccuracy(null);
      if (mode !== "bus") void compute(mode, location);
    };
  }, [mode, compute]);

  const fromGps = async () => {
    setError(null);
    setLoading(true);
    setLocating(true);
    try {
      const { accuracy: precision, ...position } = await currentPosition();
      setLocating(false);
      setStart(position);
      setAccuracy(precision);
      await compute(mode, position);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Position indisponible.");
    } finally {
      setLocating(false);
      setLoading(false);
    }
  };

  const fromMap = () => {
    setError(null);
    pickLocation((location) => {
      setStart(location);
      setAccuracy(null);
      void compute(mode, location);
    });
  };

  const changeMode = (next: TravelMode) => {
    setMode(next);
    if (next === "bus") {
      setRoute(null);
      clearMap();
    } else if (start) {
      void compute(next, start);
    }
  };

  const close = () => {
    cancelPickLocation();
    clearMap();
    setRoute(null);
    setStart(null);
    setError(null);
    setOpen(false);
  };

  if (!open) {
    return (
      <Button icon={Navigation} variant="primary" onClick={() => setOpen(true)}>
        Itinéraire
      </Button>
    );
  }

  return (
    <section className="w-full space-y-3 rounded-lg border border-border p-3 text-xs" aria-label={`Itinéraire vers ${name}`}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Itinéraire vers {name}</h4>
        <button type="button" onClick={close} aria-label="Fermer l'itinéraire" className="rounded p-1 text-muted hover:text-foreground">
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div role="radiogroup" aria-label="Moyen de déplacement" className="grid grid-cols-3 gap-1">
        {MODES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={mode === id}
            onClick={() => changeMode(id)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-xs font-medium",
              mode === id ? "border-accent bg-accent/15 text-accent" : "border-border text-muted hover:bg-surface-hover",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {mode === "bus" ? (
        <p className="rounded-md bg-warning/10 p-2 leading-relaxed text-warning">
          Les lignes de bus et de minibus de Djibouti ne sont pas disponibles en données ouvertes : le trajet en bus ne peut pas être
          calculé ici. Google Maps proposera ce qu&apos;il connaît.
        </p>
      ) : isPickingLocation ? (
        <div className="flex items-center gap-2 rounded-md bg-accent/10 p-2 text-accent">
          <Hand className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">Touchez votre point de départ sur la carte.</span>
          <Button icon={X} variant="ghost" onClick={cancelPickLocation} className="px-2 py-1 text-xs">
            Annuler
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button icon={LocateFixed} disabled={loading} onClick={() => void fromGps()} className="py-2 text-xs">
            Depuis ma position
          </Button>
          <Button icon={Hand} disabled={loading} onClick={fromMap} className="py-2 text-xs">
            Choisir le départ
          </Button>
        </div>
      )}

      {locating ? (
        <p className="text-muted">Recherche de votre position (quelques secondes pour plus de précision)…</p>
      ) : (
        loading && <p className="text-muted">Calcul de l&apos;itinéraire…</p>
      )}
      {mode !== "bus" && start && !locating && (
        <p className={cn("leading-relaxed", accuracy !== null && accuracy > ROUGH_ACCURACY ? "text-warning" : "text-muted")}>
          {accuracy === null
            ? "Départ placé sur la carte."
            : accuracy > ROUGH_ACCURACY
              ? `Position approximative (± ${formatDistance(accuracy)}) : sur ordinateur, la position vient du Wi-Fi ou d'Internet. Faites glisser le point de départ bleu à votre vraie place, ou utilisez « Choisir le départ ».`
              : `Position GPS à ± ${Math.round(accuracy)} m.`}{" "}
          Vous pouvez faire glisser le point de départ pour le corriger.
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {route && mode !== "bus" && (
        <div className="space-y-2">
          <p className="text-base font-semibold">
            {formatDuration(route.duration)} <span className="text-sm font-normal text-muted">· {formatDistance(route.distance)}</span>
          </p>
          <ol className="max-h-56 space-y-1 overflow-y-auto border-t border-border pt-2" aria-label="Étapes">
            {route.steps.map((step, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>
                  {index + 1}. {step.instruction}
                </span>
                {step.distance > 0 && <span className="shrink-0 text-muted">{formatDistance(step.distance)}</span>}
              </li>
            ))}
          </ol>
          <p className="text-[11px] text-muted">Durée indicative (OpenStreetMap), sans le trafic.</p>
        </div>
      )}

      <a
        href={googleMapsDirectionsUrl(mode, destination)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 font-medium hover:bg-surface-hover"
      >
        <ExternalLink className="size-3.5" aria-hidden />
        Guidage vocal dans Google Maps
      </a>
    </section>
  );
}
