"use client";

import { Hexagon, History, Save } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { MapDrawingTool } from "@/components/map/MapDrawingTool";
import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { useAsync } from "@/hooks/useAsync";
import { SECTOR_STATUS_COLORS } from "@/hooks/useContestTerritoryLayers";
import { createSector, listContestCommunes, listSectorVersions, updateSector } from "@/services/contestService";
import type { Sector, SectorInput } from "@/types/contest";
import type { AreaGeometry, PolygonGeometry } from "@/types/geography";

import { formatArea, formatDateTime, splitErrors } from "./staffHelpers";

interface SectorFormProps {
  cityId: number;
  /** Sector to edit (detail with its geometry), or null to create one. */
  sector: Sector | null;
  onSaved: (sector: Sector) => void;
  onCancel: () => void;
}

function SectorVersions({ sectorId }: { sectorId: number }) {
  const loader = useCallback((signal: AbortSignal) => listSectorVersions(sectorId, signal), [sectorId]);
  const { state } = useAsync(loader);

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement de l&apos;historique…</p>;
  if (state.status === "error") return <p className="text-xs text-danger">{state.error.message}</p>;
  return (
    <ol className="space-y-1 text-xs text-muted" aria-label="Versions du contour">
      {state.data.map((version) => (
        <li key={version.version}>
          <span className="font-medium text-foreground">Version {version.version}</span> · {formatArea(version.area_m2)} ·{" "}
          {formatDateTime(version.created_at)}
          {version.author ? ` · ${version.author}` : ""}
        </li>
      ))}
    </ol>
  );
}

/** Creates or edits a contest sector: code, name, commune, capacity and its outline drawn on the map. */
export function SectorForm({ cityId, sector, onSaved, onCancel }: SectorFormProps) {
  const communesLoader = useCallback((signal: AbortSignal) => listContestCommunes(cityId, signal), [cityId]);
  const { state: communes } = useAsync(communesLoader);
  const [code, setCode] = useState(sector?.code ?? "");
  const [name, setName] = useState(sector?.name ?? "");
  const [districtId, setDistrictId] = useState<number | null>(sector?.district?.id ?? null);
  const [capacity, setCapacity] = useState(sector ? String(sector.capacity) : "");
  const [geometry, setGeometry] = useState<PolygonGeometry | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const outline = geometry ?? sector?.geometry ?? null;

  const handleDrawn = (drawn: AreaGeometry) => {
    if (drawn.type !== "Polygon") {
      setErrors((current) => ({ ...current, geometry: ["Un secteur est un seul contour : effacez les morceaux en trop."] }));
      return;
    }
    setGeometry(drawn);
    setErrors((current) => {
      const others = { ...current };
      delete others.geometry;
      return others;
    });
    setDrawing(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    const base = { code: code.trim().toUpperCase(), name: name.trim(), district_id: districtId, capacity: Number(capacity) };
    try {
      if (sector) {
        onSaved(await updateSector(sector.id, { ...base, ...(geometry ? { geometry } : {}) }));
      } else {
        if (!geometry) {
          setErrors({ geometry: ["Dessinez le contour du secteur sur la carte."] });
          return;
        }
        const input: SectorInput = { ...base, city_id: cityId, geometry };
        onSaved(await createSector(input));
      }
    } catch (failure) {
      const { fields, message: general } = splitErrors(failure);
      setErrors(fields);
      setMessage(general);
    } finally {
      setSaving(false);
    }
  };

  if (drawing) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">Contour du secteur {code || name}</p>
        <MapDrawingTool kind="polygon" initial={outline} color={SECTOR_STATUS_COLORS.draft} onDone={handleDrawn} onCancel={() => setDrawing(false)} />
        {errors.geometry?.map((error) => (
          <p key={error} role="alert" className="text-xs text-danger">
            {error}
          </p>
        ))}
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 rounded-lg border border-border p-3" noValidate aria-label={sector ? `Secteur ${sector.code}` : "Nouveau secteur"}>
      <p className="text-sm font-medium">{sector ? `Modifier le secteur ${sector.code}` : "Nouveau secteur"}</p>
      <FormField label="Code" required errors={errors.code} hint="Majuscules, chiffres et tirets, par exemple DJI-BAL-03.">
        {(control) => <input {...control} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} className={INPUT_CLASS} maxLength={30} />}
      </FormField>
      <FormField label="Nom" required errors={errors.name}>
        {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} maxLength={150} />}
      </FormField>
      <FormField label="Commune" errors={errors.district_id}>
        {(control) => (
          <select
            {...control}
            value={districtId ?? ""}
            onChange={(event) => setDistrictId(event.target.value ? Number(event.target.value) : null)}
            className={INPUT_CLASS}
          >
            <option value="">Non précisée</option>
            {communes.status === "success" &&
              communes.data.map((commune) => (
                <option key={commune.id} value={commune.id}>
                  {commune.name}
                </option>
              ))}
          </select>
        )}
      </FormField>
      <FormField label="Capacité" required errors={errors.capacity} hint="Nombre maximal de participants affectés à ce secteur.">
        {(control) => (
          <input {...control} type="number" min={1} max={1000} inputMode="numeric" value={capacity} onChange={(event) => setCapacity(event.target.value)} className={INPUT_CLASS} />
        )}
      </FormField>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted">
          Contour <span className="text-danger">*</span>
        </p>
        <Button icon={Hexagon} onClick={() => setDrawing(true)} className="w-full">
          {outline ? "Modifier le contour sur la carte" : "Dessiner le contour sur la carte"}
        </Button>
        {geometry && <p className="text-xs text-success">Nouveau contour prêt ({geometry.coordinates[0].length - 1} sommets).</p>}
        {sector && !geometry && (
          <p className="text-xs text-muted">
            Version {sector.version} · {formatArea(sector.area_m2)}. Chaque nouveau contour crée une version.
          </p>
        )}
        {errors.geometry?.map((error) => (
          <p key={error} role="alert" className="text-xs text-danger">
            {error}
          </p>
        ))}
      </div>

      {sector && (
        <div className="space-y-1.5">
          <button type="button" onClick={() => setShowVersions((value) => !value)} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
            <History className="size-3.5" aria-hidden />
            {showVersions ? "Masquer l'historique" : "Historique des contours"}
          </button>
          {showVersions && <SectorVersions sectorId={sector.id} />}
        </div>
      )}

      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel} disabled={saving}>
          Annuler
        </Button>
        <Button type="submit" variant="primary" icon={Save} disabled={saving}>
          {saving ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
