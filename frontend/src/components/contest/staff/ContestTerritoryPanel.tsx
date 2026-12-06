"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, Crosshair, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { fitGeometry, useContestTerritoryLayers } from "@/hooks/useContestTerritoryLayers";
import { useMap } from "@/hooks/useMap";
import { toError } from "@/lib/http";
import { cn } from "@/lib/cn";
import {
  changeSectorStatus,
  deleteExcludedZone,
  deleteSector,
  getExcludedZonesGeojson,
  getSector,
  getSectorsGeojson,
  listContestCities,
  listExcludedZones,
  listSectorOverlaps,
  listSectors,
} from "@/services/contestService";
import type { ExcludedZone, Sector, SectorStatus } from "@/types/contest";

import { ContestCityPicker } from "./ContestCityPicker";
import { ExcludedZoneForm } from "./ExcludedZoneForm";
import { SectorForm } from "./SectorForm";
import { formatArea } from "./staffHelpers";

const STATUS_TONES: Record<SectorStatus, StatusTone> = { draft: "neutral", pending_commune: "warning", published: "success" };

/** One step at a time, as the API requires. */
const NEXT_STEP: Partial<Record<SectorStatus, { status: SectorStatus; label: string }>> = {
  draft: { status: "pending_commune", label: "Soumettre à la commune" },
  pending_commune: { status: "published", label: "Publier" },
};
const PREVIOUS_STEP: Partial<Record<SectorStatus, { status: SectorStatus; label: string }>> = {
  pending_commune: { status: "draft", label: "Revenir en brouillon" },
  published: { status: "pending_commune", label: "Retirer la publication" },
};

type Editing = { kind: "sector"; sector: Sector | null } | { kind: "zone"; zone: ExcludedZone | null } | null;
type Tab = "sectors" | "zones";

const loadCities = (signal: AbortSignal) => listContestCities(signal);

/**
 * Contest territory (cartographers, administrators): sectors drawn on the map, their review
 * steps (draft → commune → published), excluded zones and overlap warnings.
 * Sectors are working zones drawn by hand, not administrative boundaries.
 */
export function ContestTerritoryPanel() {
  const { can } = useAuth();
  const { map } = useMap();
  const canEdit = can("contest_map");
  const { state: cities } = useAsync(loadCities);
  const [cityId, setCityId] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("sectors");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Editing>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshKey = `${cityId}-${version}`;
  const sectorsLoader = useCallback((signal: AbortSignal) => (cityId ? listSectors(cityId, signal) : Promise.resolve([])), [cityId]);
  const zonesLoader = useCallback((signal: AbortSignal) => (cityId ? listExcludedZones(cityId, signal) : Promise.resolve([])), [cityId]);
  const overlapsLoader = useCallback((signal: AbortSignal) => (cityId && canEdit ? listSectorOverlaps(cityId, signal) : Promise.resolve([])), [cityId, canEdit]);
  const sectorsMapLoader = useCallback((signal: AbortSignal) => getSectorsGeojson(cityId, signal), [cityId]);
  const zonesMapLoader = useCallback((signal: AbortSignal) => getExcludedZonesGeojson(cityId, signal), [cityId]);
  const { state: sectors } = useAsync(sectorsLoader, refreshKey);
  const { state: zones } = useAsync(zonesLoader, refreshKey);
  const { state: overlaps } = useAsync(overlapsLoader, refreshKey);
  const { state: sectorsMap } = useAsync(sectorsMapLoader, refreshKey);
  const { state: zonesMap } = useAsync(zonesMapLoader, refreshKey);

  useContestTerritoryLayers(
    sectorsMap.status === "success" ? sectorsMap.data : null,
    zonesMap.status === "success" ? zonesMap.data : null,
    selectedId,
  );

  const city = cities.status === "success" ? cities.data.find((item) => item.id === cityId) : undefined;
  const refresh = () => setVersion((value) => value + 1);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      refresh();
    } catch (failure) {
      setMessage(toError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  /** Selects a sector and frames it (the list has no geometry: the detail is fetched). */
  const focusSector = async (id: number) => {
    setSelectedId(id);
    try {
      fitGeometry(map, (await getSector(id)).geometry);
    } catch (failure) {
      setMessage(toError(failure).message);
    }
  };

  const editSector = async (id: number) => {
    setMessage(null);
    try {
      setEditing({ kind: "sector", sector: await getSector(id) });
      setSelectedId(id);
    } catch (failure) {
      setMessage(toError(failure).message);
    }
  };

  const removeSector = (sector: Sector) => {
    if (!window.confirm(`Supprimer le secteur ${sector.code} et l'historique de ses contours ?`)) return;
    void run(() => deleteSector(sector.id));
  };

  const removeZone = (zone: ExcludedZone) => {
    if (!window.confirm(`Supprimer la zone exclue « ${zone.name} » ?`)) return;
    void run(() => deleteExcludedZone(zone.id));
  };

  const closeEditor = () => setEditing(null);
  const saved = () => {
    setEditing(null);
    refresh();
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        Les secteurs sont des zones de travail du concours dessinées à la main, pas des limites administratives.
      </p>
      <ContestCityPicker cities={cities} value={cityId} onChange={(id) => {
        setCityId(id);
        setEditing(null);
        setSelectedId(null);
      }} />

      {cityId !== null && editing?.kind === "sector" && (
        <SectorForm key={editing.sector?.id ?? "new"} cityId={cityId} sector={editing.sector} onCancel={closeEditor} onSaved={(sector) => {
          setSelectedId(sector.id);
          saved();
        }} />
      )}
      {cityId !== null && editing?.kind === "zone" && (
        <ExcludedZoneForm key={editing.zone?.id ?? "new"} cityId={cityId} cityName={city?.name ?? ""} zone={editing.zone} onCancel={closeEditor} onSaved={saved} />
      )}

      {cityId !== null && editing === null && (
        <>
          {overlaps.status === "success" && overlaps.data.length > 0 && (
            <div role="alert" className="space-y-1 rounded-md border border-warning/50 bg-warning/10 p-2.5 text-xs">
              <p className="flex items-center gap-1.5 font-medium text-warning">
                <AlertTriangle className="size-4" aria-hidden />
                {overlaps.data.length} chevauchement{overlaps.data.length > 1 ? "s" : ""} à corriger
              </p>
              <ul className="space-y-0.5">
                {overlaps.data.map((overlap) => (
                  <li key={`${overlap.kind}-${overlap.sector.id}-${overlap.other.id}`}>
                    <button type="button" className="text-left hover:underline" onClick={() => void focusSector(overlap.sector.id)}>
                      {overlap.sector.code} déborde sur {overlap.kind === "sector" ? `le secteur ${overlap.other.code}` : `la zone exclue « ${overlap.other.name} »`} (
                      {formatArea(overlap.area_m2)})
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div role="tablist" aria-label="Territoire du concours" className="grid grid-cols-2 gap-1 rounded-md bg-surface-hover p-1 text-xs">
            {(
              [
                ["sectors", "Secteurs"],
                ["zones", "Zones exclues"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn("rounded px-2 py-1.5 font-medium", tab === id ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground")}
              >
                {label}
              </button>
            ))}
          </div>

          {message && (
            <p role="alert" className="text-xs text-danger">
              {message}
            </p>
          )}

          {tab === "sectors" && (
            <section className="space-y-2" aria-label="Secteurs">
              {canEdit && (
                <Button variant="primary" icon={Plus} onClick={() => setEditing({ kind: "sector", sector: null })} className="w-full">
                  Nouveau secteur
                </Button>
              )}
              {sectors.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
              {sectors.status === "error" && <p className="text-xs text-danger">{sectors.error.message}</p>}
              {sectors.status === "success" && sectors.data.length === 0 && (
                <p className="text-xs text-muted">Aucun secteur pour {city?.name ?? "cette ville"}. Dessinez-les d&apos;après le terrain et l&apos;image satellite.</p>
              )}
              {sectors.status === "success" && sectors.data.length > 0 && (
                <ul className="divide-y divide-border">
                  {sectors.data.map((sector) => {
                    const next = NEXT_STEP[sector.status];
                    const previous = PREVIOUS_STEP[sector.status];
                    return (
                      <li key={sector.id} className={cn("space-y-1.5 py-2 text-xs", selectedId === sector.id && "bg-accent/5")}>
                        <div className="flex items-start justify-between gap-2">
                          <button type="button" onClick={() => void focusSector(sector.id)} className="min-w-0 text-left">
                            <p className="text-sm font-medium">
                              {sector.code} · {sector.name}
                            </p>
                            <p className="text-muted">
                              {sector.district?.name ?? "Commune non précisée"} · {sector.capacity} place{sector.capacity > 1 ? "s" : ""} · {formatArea(sector.area_m2)} · v
                              {sector.version}
                            </p>
                          </button>
                          <StatusBadge tone={STATUS_TONES[sector.status]}>{sector.status_label}</StatusBadge>
                        </div>
                        {canEdit && (
                          <div className="flex flex-wrap items-center gap-1">
                            {previous && (
                              <Button icon={ChevronLeft} variant="ghost" disabled={busy} onClick={() => void run(() => changeSectorStatus(sector.id, previous.status))} className="px-2 py-1 text-xs">
                                {previous.label}
                              </Button>
                            )}
                            {next && (
                              <Button icon={ChevronRight} disabled={busy} onClick={() => void run(() => changeSectorStatus(sector.id, next.status))} className="px-2 py-1 text-xs">
                                {next.label}
                              </Button>
                            )}
                            <span className="ml-auto flex">
                              <button type="button" aria-label={`Centrer la carte sur ${sector.code}`} title="Centrer la carte" onClick={() => void focusSector(sector.id)} className="rounded p-1.5 text-muted hover:text-accent">
                                <Crosshair className="size-4" aria-hidden />
                              </button>
                              <button type="button" aria-label={`Modifier ${sector.code}`} title="Modifier" onClick={() => void editSector(sector.id)} className="rounded p-1.5 text-muted hover:text-accent">
                                <Pencil className="size-4" aria-hidden />
                              </button>
                              <button type="button" aria-label={`Supprimer ${sector.code}`} title="Supprimer" disabled={busy} onClick={() => removeSector(sector)} className="rounded p-1.5 text-muted hover:text-danger">
                                <Trash2 className="size-4" aria-hidden />
                              </button>
                            </span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {tab === "zones" && (
            <section className="space-y-2" aria-label="Zones exclues">
              <p className="text-xs text-muted">Aucune photo n&apos;est acceptée dans ces zones (aéroport, port, zones militaires…).</p>
              {canEdit && (
                <Button variant="primary" icon={Plus} onClick={() => setEditing({ kind: "zone", zone: null })} className="w-full">
                  Nouvelle zone exclue
                </Button>
              )}
              {zones.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
              {zones.status === "error" && <p className="text-xs text-danger">{zones.error.message}</p>}
              {zones.status === "success" && zones.data.length === 0 && <p className="text-xs text-muted">Aucune zone exclue.</p>}
              {zones.status === "success" && zones.data.length > 0 && (
                <ul className="divide-y divide-border">
                  {zones.data.map((zone) => (
                    <li key={zone.id} className="flex items-start justify-between gap-2 py-2 text-xs">
                      <button type="button" onClick={() => fitGeometry(map, zone.geometry)} className="min-w-0 text-left">
                        <p className="text-sm font-medium">{zone.name}</p>
                        <p className="text-muted">
                          {zone.reason_label} · {zone.city_id === null ? "toutes les villes" : city?.name} · {formatArea(zone.area_m2)}
                        </p>
                      </button>
                      {canEdit && (
                        <span className="flex shrink-0">
                          <button type="button" aria-label={`Modifier ${zone.name}`} title="Modifier" onClick={() => setEditing({ kind: "zone", zone })} className="rounded p-1.5 text-muted hover:text-accent">
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button type="button" aria-label={`Supprimer ${zone.name}`} title="Supprimer" disabled={busy} onClick={() => removeZone(zone)} className="rounded p-1.5 text-muted hover:text-danger">
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
