import { FileUp, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { GEO_LEVELS } from "@/config/geography";
import { useGeography } from "@/hooks/useGeography";
import { HttpError, toError } from "@/lib/http";
import { importGeoJson } from "@/services/geographyService";
import type { GeoLevel, ImportResult } from "@/types/geography";

/** Imports a GeoJSON FeatureCollection (all-or-nothing, "imported" status). */
export function ImportForm({ level }: { level: GeoLevel }) {
  const config = GEO_LEVELS[level];
  const { closeForm, notifyDataChanged } = useGeography();

  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [nameProperty, setNameProperty] = useState("name");
  const [codeProperty, setCodeProperty] = useState("code");
  const [parentCodeProperty, setParentCodeProperty] = useState(config.parentCodeProperty ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) {
      setErrors({ file: ["Choisissez un fichier GeoJSON."] });
      return;
    }
    setSubmitting(true);
    setErrors({});
    setFormError(null);
    setResult(null);

    try {
      setResult(
        await importGeoJson(level, {
          file,
          source: source.trim(),
          nameProperty: nameProperty.trim(),
          codeProperty: codeProperty.trim(),
          parentCodeProperty: config.parent ? parentCodeProperty.trim() : undefined,
        }),
      );
      notifyDataChanged();
    } catch (error) {
      if (error instanceof HttpError && error.status === 422) {
        setErrors(error.fieldErrors);
        setFormError("Import annulé : aucune donnée n'a été enregistrée.");
      } else {
        setFormError(toError(error).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const featureErrors = Object.entries(errors).filter(([key]) => key.startsWith("features."));

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3" noValidate>
      <h3 className="text-sm font-semibold">Importer des {config.plural.toLowerCase()} (GeoJSON)</h3>
      <p className="text-xs leading-relaxed text-muted">
        FeatureCollection en WGS 84. L&apos;import est annulé si une seule entité est invalide. Les entités importées
        reçoivent le statut « Importée » ; une donnée officielle n&apos;est jamais remplacée.
      </p>

      <FormField label="Fichier" required errors={errors.file}>
        {(control) => (
          <label
            htmlFor={control.id}
            className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted hover:border-accent/60"
          >
            <FileUp className="size-4 shrink-0" aria-hidden />
            {file ? <span className="text-foreground">{file.name}</span> : "Choisir un fichier .geojson"}
            <input
              {...control}
              type="file"
              accept=".geojson,.json,application/geo+json,application/json"
              className="sr-only"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
        )}
      </FormField>

      <FormField label="Source des données" required hint="Ex. : organisme, jeu de données, date" errors={errors.source}>
        {(control) => <input {...control} className={INPUT_CLASS} value={source} onChange={(e) => setSource(e.target.value)} />}
      </FormField>

      <div className="grid grid-cols-2 gap-2">
        <FormField label="Propriété « nom »" errors={errors.name_property}>
          {(control) => (
            <input {...control} className={INPUT_CLASS} value={nameProperty} onChange={(e) => setNameProperty(e.target.value)} />
          )}
        </FormField>
        <FormField label="Propriété « code »" errors={errors.code_property}>
          {(control) => (
            <input {...control} className={INPUT_CLASS} value={codeProperty} onChange={(e) => setCodeProperty(e.target.value)} />
          )}
        </FormField>
      </div>

      {config.parent && (
        <FormField
          label={`Propriété « code ${GEO_LEVELS[config.parent].label.toLowerCase()} »`}
          hint={`Code de l'entité parente (${GEO_LEVELS[config.parent].label.toLowerCase()}), déjà enregistrée`}
          errors={errors.parent_code_property}
        >
          {(control) => (
            <input
              {...control}
              className={INPUT_CLASS}
              value={parentCodeProperty}
              onChange={(e) => setParentCodeProperty(e.target.value)}
            />
          )}
        </FormField>
      )}

      {formError && (
        <p role="alert" className="text-xs text-danger">
          {formError}
        </p>
      )}
      {featureErrors.length > 0 && (
        <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-danger/30 bg-danger/10 p-2 text-xs">
          {featureErrors.map(([key, messages]) => (
            <li key={key}>
              <span className="font-mono text-danger">Entité n° {Number(key.split(".")[1]) + 1}</span> : {messages.join(" ")}
            </li>
          ))}
        </ul>
      )}
      {result && (
        <p role="status" className="rounded-md bg-success/15 px-3 py-2 text-xs text-success">
          Import terminé : {result.created} créée(s), {result.updated} mise(s) à jour.
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button onClick={closeForm} disabled={submitting}>
          {result ? "Fermer" : "Annuler"}
        </Button>
        <Button type="submit" variant="primary" icon={Upload} disabled={submitting}>
          {submitting ? "Import…" : "Importer"}
        </Button>
      </div>
    </form>
  );
}
