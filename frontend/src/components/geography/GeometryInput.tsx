import { FileUp } from "lucide-react";
import { useId, useState } from "react";

import { countVertices, extractAreaGeometry } from "@/lib/geojson";
import { cn } from "@/lib/cn";
import type { AreaGeometry } from "@/types/geography";

export type GeometryChange =
  | { mode: "keep" }
  | { mode: "remove" }
  | { mode: "set"; geometry: AreaGeometry; fileName: string };

interface GeometryInputProps {
  value: GeometryChange;
  onChange: (change: GeometryChange) => void;
  /** Whether the area already has a geometry (edit mode). */
  hasExisting: boolean;
  errors?: string[];
}

/** Geometry from a GeoJSON file (no drawing: boundaries must come from a verified source). */
export function GeometryInput({ value, onChange, hasExisting, errors }: GeometryInputProps) {
  const inputId = useId();
  const [fileError, setFileError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const showFilePicker = choosing || value.mode === "set";

  const options = hasExisting
    ? ([
        ["keep", "Conserver"],
        ["set", "Remplacer"],
        ["remove", "Supprimer"],
      ] as const)
    : ([
        ["keep", "Aucune pour l'instant"],
        ["set", "Fichier GeoJSON"],
      ] as const);

  const handleFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    try {
      const result = extractAreaGeometry(JSON.parse(await file.text()));
      if (result.ok) onChange({ mode: "set", geometry: result.geometry, fileName: file.name });
      else setFileError(result.error);
    } catch {
      setFileError("Le fichier n'est pas un JSON valide.");
    }
  };

  const selectMode = (mode: GeometryChange["mode"]) => {
    setFileError(null);
    if (mode === "set") setChoosing(true);
    else {
      setChoosing(false);
      onChange({ mode });
    }
  };

  const activeMode = showFilePicker ? "set" : value.mode;
  const messages = [...(fileError ? [fileError] : []), ...(errors ?? [])];

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium text-muted">Géométrie (WGS 84)</legend>
      <div role="radiogroup" aria-label="Géométrie" className="flex flex-wrap gap-1">
        {options.map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={activeMode === mode}
            onClick={() => selectMode(mode)}
            className={cn(
              "rounded-md border px-2.5 py-1 text-xs transition-colors",
              activeMode === mode ? "border-accent/60 bg-accent/10 text-accent" : "border-border text-muted hover:bg-surface-hover",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {showFilePicker && (
        <label
          htmlFor={inputId}
          className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted hover:border-accent/60"
        >
          <FileUp className="size-4 shrink-0" aria-hidden />
          {value.mode === "set" ? (
            <span>
              <span className="text-foreground">{value.fileName}</span> — {value.geometry.type},{" "}
              {countVertices(value.geometry)} sommets
            </span>
          ) : (
            <span>Choisir un fichier .geojson (Polygon ou MultiPolygon)</span>
          )}
          <input
            id={inputId}
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            className="sr-only"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </label>
      )}

      {value.mode === "remove" && (
        <p className="text-xs text-warning">La géométrie sera supprimée : l&apos;entité apparaîtra en « données manquantes ».</p>
      )}

      {messages.length > 0 && (
        <ul className="space-y-0.5 text-xs text-danger" role="alert">
          {messages.map((message) => <li key={message}>{message}</li>)}
        </ul>
      )}
    </fieldset>
  );
}
