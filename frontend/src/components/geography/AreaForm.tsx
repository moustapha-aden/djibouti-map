import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { DATA_STATUSES, GEO_LEVELS } from "@/config/geography";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { HttpError, toError } from "@/lib/http";
import { createArea, updateArea } from "@/services/geographyService";
import type { AreaDetails, AreaPayload, DataStatus, GeoLevel } from "@/types/geography";

import { GeometryInput, type GeometryChange } from "./GeometryInput";
import { ParentSelect } from "./ParentSelect";

interface AreaFormProps {
  level: GeoLevel;
  /** Area being edited; undefined when creating. */
  area?: AreaDetails;
  /** Pre-selected parent when creating from a filtered list. */
  defaultParentId?: number | null;
}

/** Create / edit form of a region, district or neighborhood. */
export function AreaForm({ level, area, defaultParentId = null }: AreaFormProps) {
  const config = GEO_LEVELS[level];
  const { closeForm, notifyDataChanged, select } = useGeography();
  // The "official" status is reserved to administrators (also enforced by the API).
  const canCertify = useAuth().can("certify_data");

  const [name, setName] = useState(area?.name ?? "");
  const [code, setCode] = useState(area?.code ?? "");
  const [description, setDescription] = useState(area?.description ?? "");
  const [dataStatus, setDataStatus] = useState<DataStatus>(area?.data_status ?? "pending");
  const [source, setSource] = useState(area?.source ?? "");
  // Creation without a chosen parent: undefined, so the select pre-selects Djibouti.
  const [parentId, setParentId] = useState<number | null | undefined>(
    area ? (area.parent?.id ?? null) : (defaultParentId ?? undefined),
  );
  const [geometry, setGeometry] = useState<GeometryChange>({ mode: "keep" });
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    const payload: AreaPayload = {
      name: name.trim(),
      code: code.trim(),
      description: description.trim() || null,
      data_status: dataStatus,
      source: source.trim() || null,
      ...(config.parentKey && parentId ? { [config.parentKey]: parentId } : {}),
      ...(geometry.mode === "set" ? { geometry: geometry.geometry } : {}),
      ...(geometry.mode === "remove" ? { geometry: null } : {}),
    };

    try {
      const saved = area ? await updateArea(level, area.id, payload) : await createArea(level, payload);
      notifyDataChanged();
      closeForm();
      select({ level, id: saved.id }, { fit: saved.has_geometry });
    } catch (error) {
      if (error instanceof HttpError && error.status === 422) {
        setFieldErrors(error.fieldErrors);
        setFormError("Certains champs sont invalides.");
      } else {
        setFormError(toError(error).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3" noValidate>
      <h3 className="text-sm font-semibold">
        {area ? `Modifier « ${area.name} »` : `Nouvelle entité — ${config.label}`}
      </h3>

      <FormField label="Nom" required errors={fieldErrors.name}>
        {(control) => (
          <input {...control} className={INPUT_CLASS} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />
        )}
      </FormField>

      <FormField label="Code" required hint="Identifiant unique (lettres, chiffres, - et _)" errors={fieldErrors.code}>
        {(control) => (
          <input {...control} className={INPUT_CLASS} value={code} maxLength={50} onChange={(e) => setCode(e.target.value)} />
        )}
      </FormField>

      {config.parent && config.parentKey && (
        <FormField label={GEO_LEVELS[config.parent].label} required errors={fieldErrors[config.parentKey]}>
          {(control) => <ParentSelect {...control} level={config.parent!} value={parentId} onChange={setParentId} />}
        </FormField>
      )}

      <FormField label="Statut des données" errors={fieldErrors.data_status}>
        {(control) => (
          <select
            {...control}
            className={INPUT_CLASS}
            value={dataStatus}
            onChange={(e) => setDataStatus(e.target.value as DataStatus)}
          >
            {Object.entries(DATA_STATUSES).filter(([value]) => value !== "official" || canCertify).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        label="Source"
        required={dataStatus === "official"}
        hint="Provenance des données (obligatoire pour une donnée officielle)"
        errors={fieldErrors.source}
      >
        {(control) => (
          <input {...control} className={INPUT_CLASS} value={source} maxLength={255} onChange={(e) => setSource(e.target.value)} />
        )}
      </FormField>

      <FormField label="Description" errors={fieldErrors.description}>
        {(control) => (
          <textarea
            {...control}
            className={INPUT_CLASS}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </FormField>

      <GeometryInput
        value={geometry}
        onChange={setGeometry}
        hasExisting={Boolean(area?.has_geometry)}
        existingGeometry={area?.geometry ?? null}
        color={GEO_LEVELS[level].color}
        errors={fieldErrors.geometry}
      />

      {formError && (
        <p role="alert" className="text-xs text-danger">
          {formError}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button onClick={closeForm} disabled={submitting}>
          Annuler
        </Button>
        <Button type="submit" variant="primary" icon={Save} disabled={submitting}>
          {submitting ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
