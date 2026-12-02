"use client";

import { Plus, Save, Spline, Trash2, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";

import { MapDrawingTool } from "@/components/map/MapDrawingTool";
import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { extractStreetGeometry } from "@/lib/geojson";
import { HttpError, toError } from "@/lib/http";
import { createStreet, deleteStreet, listStreets, updateStreet } from "@/services/addressingService";
import type { Street, StreetGeometry, StreetStatus } from "@/types/addressing";

/** Same colour as the street lines of the map. */
const STREET_COLOR = "#f59e0b";

/** Stable loader for useAsync (module level). */
const loadAllStreets = (signal: AbortSignal) => listStreets({}, signal);

function errorMessages(failure: unknown): string[] {
  if (failure instanceof HttpError) {
    const fields = Object.values(failure.fieldErrors).flat();
    return fields.length > 0 ? fields : [failure.message];
  }
  return [toError(failure).message];
}

interface StreetGeometryInputProps {
  geometry: StreetGeometry | null;
  /** Current line of an existing street, edited when drawing. */
  initial?: StreetGeometry | null;
  errors?: string[];
  onChange: (geometry: StreetGeometry | null, problem?: string) => void;
}

/** Street line: drawn on the map (finger or mouse) or read from a GeoJSON file. */
function StreetGeometryInput({ geometry, initial, errors, onChange }: StreetGeometryInputProps) {
  const [drawing, setDrawing] = useState(false);

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const extracted = extractStreetGeometry(JSON.parse(await file.text()));
      if (extracted.ok) onChange(extracted.geometry);
      else onChange(null, extracted.error);
    } catch {
      onChange(null, "Le fichier n'est pas un JSON valide.");
    }
  };

  if (drawing) {
    return (
      <MapDrawingTool
        kind="line"
        initial={geometry ?? initial ?? null}
        color={STREET_COLOR}
        onDone={(drawn) => {
          onChange(drawn);
          setDrawing(false);
        }}
        onCancel={() => setDrawing(false)}
      />
    );
  }

  const parts = geometry ? (geometry.type === "LineString" ? 1 : geometry.coordinates.length) : 0;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted">Tracé de la rue (facultatif)</p>
      <div className="grid grid-cols-2 gap-2">
        <Button icon={Spline} onClick={() => setDrawing(true)} className="py-2 md:py-1.5">
          {geometry || initial ? "Modifier le tracé" : "Dessiner sur la carte"}
        </Button>
        <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-surface-hover md:py-1.5">
          <Upload className="size-4" aria-hidden />
          Fichier GeoJSON
          <input
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            className="sr-only"
            onChange={(event) => void readFile(event.target.files?.[0])}
          />
        </label>
      </div>
      {geometry ? (
        <p className="text-xs text-success">
          Tracé prêt : {parts} tronçon{parts > 1 ? "s" : ""}.{" "}
          <button type="button" className="text-muted underline" onClick={() => onChange(null)}>
            Retirer
          </button>
        </p>
      ) : (
        !errors?.length && <p className="text-xs text-muted">Sans tracé, la rue peut quand même être choisie par les agents.</p>
      )}
      {errors?.map((message) => (
        <p key={message} role="alert" className="text-xs text-danger">
          {message}
        </p>
      ))}
    </div>
  );
}

/** Draws or replaces the line of an existing street. */
function StreetLineEditor({ street, onSaved, onClose }: { street: Street; onSaved: () => void; onClose: () => void }) {
  const [geometry, setGeometry] = useState<StreetGeometry | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!geometry) return;
    setSaving(true);
    setErrors([]);
    try {
      await updateStreet(street.id, { geometry });
      onSaved();
    } catch (failure) {
      setErrors(errorMessages(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <p className="text-sm font-medium">Tracé de la rue : {street.name}</p>
      <StreetGeometryInput
        geometry={geometry}
        initial={street.geometry ?? null}
        errors={errors}
        onChange={(next, problem) => {
          setGeometry(next);
          setErrors(problem ? [problem] : []);
        }}
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onClose} disabled={saving}>
          Fermer
        </Button>
        <Button variant="primary" icon={Save} disabled={!geometry || saving} onClick={() => void save()}>
          {saving ? "Enregistrement…" : "Enregistrer le tracé"}
        </Button>
      </div>
    </div>
  );
}

/** Street list, creation (name, code, status, line drawn or imported) and line editing. */
export function StreetManager() {
  const { can } = useAuth();
  const { notifyDataChanged } = useGeography();
  const canManage = can("manage_geography");
  const canCertify = can("certify_data");
  const { state, reload } = useAsync(loadAllStreets);
  const [creating, setCreating] = useState(false);
  const [editingLine, setEditingLine] = useState<Street | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<StreetStatus>("proposed");
  const [source, setSource] = useState("");
  const [geometry, setGeometry] = useState<StreetGeometry | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const changed = () => {
    reload();
    notifyDataChanged(); // refreshes the street lines of the map
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      await createStreet({ name, code, status, source: source || null, ...(geometry ? { geometry } : {}) });
      setCreating(false);
      setName("");
      setCode("");
      setSource("");
      setGeometry(null);
      changed();
    } catch (failure) {
      if (failure instanceof HttpError && Object.keys(failure.fieldErrors).length > 0) setErrors(failure.fieldErrors);
      else setMessage(toError(failure).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    setMessage(null);
    try {
      await deleteStreet(id);
      changed();
    } catch (failure) {
      setMessage(toError(failure).message);
    }
  };

  if (editingLine) {
    return (
      <StreetLineEditor
        street={editingLine}
        onClose={() => setEditingLine(null)}
        onSaved={() => {
          setEditingLine(null);
          changed();
        }}
      />
    );
  }

  return (
    <div className="space-y-3">
      {canManage && !creating && (
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)} className="w-full py-2 md:py-1.5">
          Ajouter une rue
        </Button>
      )}
      {creating && (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 rounded-lg border border-border p-3" noValidate aria-label="Nouvelle rue">
          <FormField label="Nom de la rue" required errors={errors.name}>
            {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} />}
          </FormField>
          <FormField label="Code" required errors={errors.code} hint="Lettres, chiffres, tirets (ex. BAL-R12).">
            {(control) => <input {...control} value={code} onChange={(event) => setCode(event.target.value)} className={INPUT_CLASS} />}
          </FormField>
          <FormField label="Statut du nom" errors={errors.status}>
            {(control) => (
              <select {...control} value={status} onChange={(event) => setStatus(event.target.value as StreetStatus)} className={INPUT_CLASS}>
                <option value="proposed">Proposée</option>
                {canCertify && <option value="validated">Validée par la commune</option>}
              </select>
            )}
          </FormField>
          <FormField label="Source / décision communale" required={status === "validated"} errors={errors.source}>
            {(control) => <input {...control} value={source} onChange={(event) => setSource(event.target.value)} className={INPUT_CLASS} />}
          </FormField>
          <StreetGeometryInput
            geometry={geometry}
            errors={errors.geometry}
            onChange={(next, problem) => {
              setGeometry(next);
              setErrors((current) => {
                const others = { ...current };
                delete others.geometry;
                return problem ? { ...others, geometry: [problem] } : others;
              });
            }}
          />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreating(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer la rue"}
            </Button>
          </div>
        </form>
      )}
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" &&
        (state.data.length === 0 ? (
          <p className="text-xs text-muted">Aucune rue enregistrée. Les noms de rue sont décidés par la commune.</p>
        ) : (
          <ul className="divide-y divide-border" aria-label="Rues">
            {state.data.map((street) => {
              const editable = canManage && (street.status !== "validated" || canCertify);
              return (
                <li key={street.id} className="flex items-start justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{street.name}</p>
                    <p className="text-muted">
                      {street.code} · {street.addresses_count} adresse(s){street.has_geometry ? " · tracé" : " · sans tracé"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <StatusBadge tone={street.status === "validated" ? "success" : "warning"}>{street.status_label}</StatusBadge>
                    {editable && (
                      <button
                        type="button"
                        aria-label={`${street.has_geometry ? "Modifier" : "Dessiner"} le tracé de ${street.name}`}
                        title={street.has_geometry ? "Modifier le tracé" : "Dessiner le tracé"}
                        onClick={() => setEditingLine(street)}
                        className="rounded p-2 text-muted hover:text-accent"
                      >
                        <Spline className="size-4" aria-hidden />
                      </button>
                    )}
                    {editable && street.addresses_count === 0 && (
                      <button
                        type="button"
                        aria-label={`Supprimer la rue ${street.name}`}
                        onClick={() => void remove(street.id)}
                        className="rounded p-2 text-muted hover:text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ))}
    </div>
  );
}
