import { Layers } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { IconButton } from "@/components/ui/IconButton";
import { Switch } from "@/components/ui/Switch";
import { BASEMAPS } from "@/config/basemaps";
import { TERRAIN_EXAGGERATION } from "@/config/map";
import { SATELLITE_PROVIDERS } from "@/config/mapSources";
import { useDismiss } from "@/hooks/useDismiss";
import { useMap, useMapController } from "@/hooks/useMap";
import { cn } from "@/lib/cn";
import { BUILDING_COLORS } from "@/lib/map/buildingLayers";
import type { SatelliteProviderId } from "@/types/map";

const IMAGERY_CHOICES: readonly { id: SatelliteProviderId; label: string; fallbackDescription: string }[] = [
  { id: "esri", label: "Esri (haute résolution)", fallbackDescription: "Clé ArcGIS non configurée" },
  { id: "sentinel2", label: "Sentinel-2", fallbackDescription: "10 m" },
];

function SectionTitle({ children }: { children: string }) {
  return <h3 className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{children}</h3>;
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className="size-3 shrink-0 rounded-sm ring-1 ring-black/20" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </li>
  );
}

/** Header menu: base map style, terrain and 3D buildings. */
export function MapStyleMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { settings } = useMap();
  const { updateSettings } = useMapController();

  const close = useCallback(() => setOpen(false), []);
  useDismiss(containerRef, open, close);

  return (
    <div ref={containerRef} className="relative">
      <IconButton
        label="Style de carte et 3D"
        icon={Layers}
        active={open}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      />

      {open && (
        <div
          role="dialog"
          aria-label="Style de carte et 3D"
          className="fixed inset-x-2 top-14 z-50 max-h-[calc(100dvh-4rem)] space-y-4 overflow-y-auto rounded-lg border border-border bg-surface p-2 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80"
        >
          <section className="space-y-1">
            <SectionTitle>Fond de carte</SectionTitle>
            <div role="radiogroup" aria-label="Fond de carte" className="space-y-1">
              {BASEMAPS.map((basemap) => {
                const selected = settings.basemap === basemap.id;
                return (
                  <button
                    key={basemap.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => updateSettings({ basemap: basemap.id })}
                    className={cn(
                      "w-full rounded-md border px-3 py-2 text-left transition-colors",
                      selected ? "border-accent/60 bg-accent/10" : "border-transparent hover:bg-surface-hover",
                    )}
                  >
                    <span className={cn("block text-sm font-medium", selected && "text-accent")}>{basemap.label}</span>
                    <span className="block text-xs text-muted">{basemap.description}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {settings.basemap !== "standard" && (
            <section className="space-y-1">
              <SectionTitle>Source de l&apos;imagerie</SectionTitle>
              <div role="radiogroup" aria-label="Source de l'imagerie" className="grid grid-cols-2 gap-1">
                {IMAGERY_CHOICES.map(({ id, label, fallbackDescription }) => {
                  const provider = SATELLITE_PROVIDERS[id];
                  const selected = settings.satelliteProvider === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!provider}
                      onClick={() => updateSettings({ satelliteProvider: id })}
                      className={cn(
                        "rounded-md border px-2.5 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                        selected ? "border-accent/60 bg-accent/10" : "border-border enabled:hover:bg-surface-hover",
                      )}
                    >
                      <span className={cn("block text-xs font-medium", selected && "text-accent")}>{label}</span>
                      <span className="block text-[11px] text-muted">{provider?.description ?? fallbackDescription}</span>
                    </button>
                  );
                })}
              </div>
              {!SATELLITE_PROVIDERS.esri && (
                <p className="px-2 text-[11px] leading-relaxed text-muted">
                  Imagerie haute résolution : renseignez NEXT_PUBLIC_ARCGIS_API_KEY dans frontend/.env.local.
                </p>
              )}
            </section>
          )}

          <section className="space-y-1">
            <SectionTitle>Relief</SectionTitle>
            <Switch
              label="Terrain 3D"
              description="Modèle d'élévation SRTM (~30 m)"
              checked={settings.terrain}
              onChange={(terrain) => updateSettings({ terrain })}
            />
            <label className={cn("block px-2 py-1", !settings.terrain && "opacity-40")}>
              <span className="flex justify-between text-xs text-muted">
                <span>Exagération verticale</span>
                <span className="font-mono">×{settings.terrainExaggeration.toFixed(1)}</span>
              </span>
              <input
                type="range"
                min={TERRAIN_EXAGGERATION.min}
                max={TERRAIN_EXAGGERATION.max}
                step={TERRAIN_EXAGGERATION.step}
                value={settings.terrainExaggeration}
                disabled={!settings.terrain}
                onChange={(event) => updateSettings({ terrainExaggeration: Number(event.target.value) })}
                className="mt-1 w-full accent-(--color-accent)"
              />
            </label>
          </section>

          <section className="space-y-1">
            <SectionTitle>Bâtiments</SectionTitle>
            <Switch
              label="Bâtiments 3D"
              description="Hauteurs OpenStreetMap, à partir du zoom 14"
              checked={settings.buildings3d}
              onChange={(buildings3d) => updateSettings({ buildings3d })}
            />
            <ul className="space-y-1 px-2 text-xs text-muted">
              <LegendItem color={BUILDING_COLORS.documented} label="Hauteur renseignée dans OSM (extrudé)" />
              <LegendItem
                color={settings.basemap === "standard" ? BUILDING_COLORS.unknownOnMap : BUILDING_COLORS.unknownOnImagery}
                label="Hauteur non renseignée (emprise au sol)"
              />
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
