"use client";

import { Hexagon, Save } from "lucide-react";
import { useState, type FormEvent } from "react";

import { MapDrawingTool } from "@/components/map/MapDrawingTool";
import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { EXCLUDED_ZONE_COLOR } from "@/hooks/useContestTerritoryLayers";
import { createExcludedZone, updateExcludedZone } from "@/services/contestService";
import type { ExcludedZone, ExclusionReason } from "@/types/contest";
import type { AreaGeometry } from "@/types/geography";

import { splitErrors } from "./staffHelpers";

const REASONS: { value: ExclusionReason; label: string }[] = [
  { value: "airport", label: "Aéroport" },
  { value: "port", label: "Port" },
  { value: "military", label: "Zone militaire" },
  { value: "other", label: "Autre" },
];

interface ExcludedZoneFormProps {
  cityId: number;
  cityName: string;
  zone: ExcludedZone | null;
  onSaved: () => void;
  onCancel: () => void;
}

/** Zone where photos are forbidden (airport, port, military area…): one or several outlines. */
export function ExcludedZoneForm({ cityId, cityName, zone, onSaved, onCancel }: ExcludedZoneFormProps) {
  const [name, setName] = useState(zone?.name ?? "");
  const [reason, setReason] = useState<ExclusionReason>(zone?.reason ?? "airport");
  const [everywhere, setEverywhere] = useState(zone ? zone.city_id === null : false);
  const [geometry, setGeometry] = useState<AreaGeometry | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const outline = geometry ?? zone?.geometry ?? null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrors({});
    setMessage(null);
    if (!zone && !geometry) {
      setErrors({ geometry: ["Dessinez le contour de la zone sur la carte."] });
      return;
    }
    setSaving(true);
    const base = { name: name.trim(), reason, city_id: everywhere ? null : cityId };
    try {
      if (zone) await updateExcludedZone(zone.id, { ...base, ...(geometry ? { geometry } : {}) });
      else if (geometry) await createExcludedZone({ ...base, geometry });
      onSaved();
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
        <p className="text-sm font-medium">Contour de la zone exclue {name}</p>
        <MapDrawingTool
          kind="polygon"
          initial={outline}
          color={EXCLUDED_ZONE_COLOR}
          onDone={(drawn) => {
            setGeometry(drawn);
            setDrawing(false);
          }}
          onCancel={() => setDrawing(false)}
        />
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 rounded-lg border border-border p-3" noValidate aria-label={zone ? `Zone ${zone.name}` : "Nouvelle zone exclue"}>
      <p className="text-sm font-medium">{zone ? `Modifier la zone ${zone.name}` : "Nouvelle zone exclue"}</p>
      <FormField label="Nom" required errors={errors.name}>
        {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} maxLength={150} />}
      </FormField>
      <FormField label="Motif" required errors={errors.reason}>
        {(control) => (
          <select {...control} value={reason} onChange={(event) => setReason(event.target.value as ExclusionReason)} className={INPUT_CLASS}>
            {REASONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={everywhere} onChange={(event) => setEverywhere(event.target.checked)} />
        S&apos;applique à toutes les villes (sinon seulement à {cityName})
      </label>
      <div className="space-y-1.5">
        <Button icon={Hexagon} onClick={() => setDrawing(true)} className="w-full">
          {outline ? "Modifier le contour sur la carte" : "Dessiner le contour sur la carte"}
        </Button>
        {geometry && <p className="text-xs text-success">Nouveau contour prêt.</p>}
        {errors.geometry?.map((error) => (
          <p key={error} role="alert" className="text-xs text-danger">
            {error}
          </p>
        ))}
      </div>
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
