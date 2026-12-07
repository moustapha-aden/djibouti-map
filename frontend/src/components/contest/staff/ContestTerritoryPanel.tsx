"use client";

import { Crosshair, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { fitGeometry, useContestTerritoryLayers } from "@/hooks/useContestTerritoryLayers";
import { useMap } from "@/hooks/useMap";
import { HttpError, toError } from "@/lib/http";
import { cn } from "@/lib/cn";
import { deleteExcludedZone, getCommunesGeojson, getExcludedZonesGeojson, listContestCities, listExcludedZones, updateCommune } from "@/services/contestService";
import type { ContestCommuneCollection, ContestCommuneInput, ContestCommuneRow, ExcludedZone } from "@/types/contest";

import { ContestCityPicker } from "./ContestCityPicker";
import { ExcludedZoneForm } from "./ExcludedZoneForm";
import { formatArea } from "./staffHelpers";

type Editing = { kind: "zone"; zone: ExcludedZone | null } | null;
type Tab = "communes" | "zones";

const loadCities = (signal: AbortSignal) => listContestCities(signal);

function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

/** One commune: places taken, capacity and opening (writers), outline framed on click. */
function CommuneItem({
  commune,
  feature,
  canEdit,
  selected,
  onFocus,
  onSaved,
}: {
  commune: ContestCommuneRow;
  feature: ContestCommuneCollection["features"][number] | undefined;
  canEdit: boolean;
  selected: boolean;
  onFocus: () => void;
  onSaved: () => void;
}) {
  const [capacity, setCapacity] = useState(String(commune.capacity ?? ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (input: ContestCommuneInput) => {
    setBusy(true);
    setError(null);
    try {
      await updateCommune(commune.district_id, input);
      onSaved();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  const capacityValue = Number(capacity);
  const capacityChanged = capacity !== "" && Number.isInteger(capacityValue) && capacityValue >= 1 && capacityValue !== commune.capacity;

  return (
    <li className={cn("space-y-1.5 py-2 text-xs", selected && "bg-accent/5")}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onFocus} disabled={!feature?.geometry} className="min-w-0 text-left disabled:cursor-default">
          <p className="text-sm font-medium">{commune.name}</p>
          <p className="text-muted">
            {commune.has_geometry ? "Limites sur la carte" : "Sans limites sur la carte"} · {commune.neighborhoods_count} quartier(s) · {commune.taken} place(s) prise(s)
            {commune.capacity !== null && ` sur ${commune.capacity}`}
          </p>
        </button>
        <span className="flex shrink-0 items-center gap-1">
          <StatusBadge tone={commune.is_open ? "success" : "neutral"}>{commune.is_open ? "Ouverte" : "Fermée"}</StatusBadge>
          {feature?.geometry && (
            <button type="button" aria-label={`Centrer la carte sur ${commune.name}`} title="Centrer la carte" onClick={onFocus} className="rounded p-1.5 text-muted hover:text-accent">
              <Crosshair className="size-4" aria-hidden />
            </button>
          )}
        </span>
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <div className={cn("flex-1", busy && "pointer-events-none opacity-60")}>
            <Switch
              label="Ouverte au concours"
              description={commune.has_geometry ? undefined : "Impossible sans limites sur la carte"}
              checked={commune.is_open}
              onChange={(checked) => void save({ is_open: checked })}
            />
          </div>
          <label className="flex items-center gap-1.5">
            <span className="text-muted">Places</span>
            <input
              type="number"
              min={1}
              max={1000}
              step={1}
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              onBlur={() => capacityChanged && void save({ capacity: capacityValue })}
              className={cn(INPUT_CLASS, "w-20 py-1")}
              aria-label={`Nombre de places de ${commune.name}`}
            />
          </label>
          <Button icon={Save} disabled={busy || !capacityChanged} onClick={() => void save({ capacity: capacityValue })} className="px-2 py-1 text-xs">
            Enregistrer
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/**
 * Contest territory (cartographers, administrators): the communes of each city (outline = commune
 * of the map; places and opening set here) and the excluded zones drawn by hand.
 */
export function ContestTerritoryPanel() {
  const { can } = useAuth();
  const { map } = useMap();
  const canEdit = can("contest_map");
  const { state: cities } = useAsync(loadCities);
  const [cityId, setCityId] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("communes");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Editing>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshKey = `${cityId}-${version}`;
  const zonesLoader = useCallback((signal: AbortSignal) => (cityId ? listExcludedZones(cityId, signal) : Promise.resolve([])), [cityId]);
  const communesMapLoader = useCallback((signal: AbortSignal) => getCommunesGeojson(cityId, signal), [cityId]);
  const zonesMapLoader = useCallback((signal: AbortSignal) => getExcludedZonesGeojson(cityId, signal), [cityId]);
  const { state: zones } = useAsync(zonesLoader, refreshKey);
  const { state: communesMap } = useAsync(communesMapLoader, refreshKey);
  const { state: zonesMap } = useAsync(zonesMapLoader, refreshKey);

  useContestTerritoryLayers(
    communesMap.status === "success" ? communesMap.data : null,
    zonesMap.status === "success" ? zonesMap.data : null,
    selectedId,
  );

  const city = cities.status === "success" ? cities.data.find((item) => item.id === cityId) : undefined;
  const refresh = () => setVersion((value) => value + 1);
  const communeFeatures = communesMap.status === "success" ? communesMap.data.features : [];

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
        Les communes et leurs limites sont celles de la carte. Le concours y ajoute le nombre de places et l&apos;ouverture ; les participants choisissent ensuite leur quartier parmi ceux de la commune.
      </p>
      <ContestCityPicker cities={cities} value={cityId} onChange={(id) => {
        setCityId(id);
        setEditing(null);
        setSelectedId(null);
      }} />

      {cityId !== null && editing?.kind === "zone" && (
        <ExcludedZoneForm key={editing.zone?.id ?? "new"} cityId={cityId} cityName={city?.name ?? ""} zone={editing.zone} onCancel={closeEditor} onSaved={saved} />
      )}

      {cityId !== null && editing === null && (
        <>
          <div role="tablist" aria-label="Territoire du concours" className="grid grid-cols-2 gap-1 rounded-md bg-surface-hover p-1 text-xs">
            {(
              [
                ["communes", "Communes"],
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

          {tab === "communes" && (
            <section className="space-y-2" aria-label="Communes">
              {communesMap.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
              {communesMap.status === "error" && <p className="text-xs text-danger">{communesMap.error.message}</p>}
              {communesMap.status === "success" && communeFeatures.length === 0 && (
                <p className="text-xs text-muted">Aucune commune sur la carte pour {city?.name ?? "cette ville"}.</p>
              )}
              {communeFeatures.length > 0 && (
                <ul className="divide-y divide-border">
                  {communeFeatures.map((feature) => (
                    <CommuneItem
                      key={`${feature.properties.district_id}-${feature.properties.capacity}-${feature.properties.is_open}`}
                      commune={feature.properties}
                      feature={feature}
                      canEdit={canEdit}
                      selected={selectedId === feature.properties.district_id}
                      onFocus={() => {
                        setSelectedId(feature.properties.district_id);
                        fitGeometry(map, feature.geometry);
                      }}
                      onSaved={refresh}
                    />
                  ))}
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
