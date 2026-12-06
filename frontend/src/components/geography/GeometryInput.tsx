import { FileUp, PenLine } from "lucide-react";
import { useId, useState } from "react";

import { countVertices, extractAreaGeometry } from "@/lib/geojson";
import { cn } from "@/lib/cn";
import type { AreaGeometry } from "@/types/geography";

import { BoundaryDrawingTool } from "./BoundaryDrawingTool";

/** Label of a geometry drawn by hand on the map (instead of a file name). */
export const DRAWN_GEOMETRY = "Contour dessiné sur la carte";

export type GeometryChange =
  | { mode: "keep" }
  | { mode: "remove" }
  | { mode: "set"; geometry: AreaGeometry; fileName: string };

interface GeometryInputProps {
  value: GeometryChange;
  onChange: (change: GeometryChange) => void;
  /** Whether the area already has a geometry (edit mode). */
  hasExisting: boolean;
  /** Existing boundary, offered for editing in the drawing tool. */
  existingGeometry?: AreaGeometry | null;
  /** Colour of the level, used for the drawing. */
  color: string;
  errors?: string[];
}

type Choice = "keep" | "file" | "draw" | "remove";

/**
 * Geometry from a GeoJSON file or drawn by hand on the map (field knowledge), never copied
 * from a third-party map. The API validates it again (PostGIS topology, Djibouti envelope).
 */
export function GeometryInput({ value, onChange, hasExisting, existingGeometry, color, errors }: GeometryInputProps) {
  const inputId = useId();
  const [fileError, setFileError] = useState<string | null>(null);
  const [choice, setChoice] = useState<Choice>(value.mode === "set" ? (value.fileName === DRAWN_GEOMETRY ? "draw" : "file") : value.mode);
  const [drawing, setDrawingOpen] = useState(false);

  const options: readonly (readonly [Choice, string])[] = hasExisting
    ? [
        ["keep", "Conserver"],
        ["draw", "Redessiner"],
        ["file", "Fichier GeoJSON"],
        ["remove", "Supprimer"],
      ]
    : [
        ["keep", "Aucune pour l'instant"],
        ["draw", "Dessiner sur la carte"],
        ["file", "Fichier GeoJSON"],
      ];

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

  const select = (next: Choice) => {
    setFileError(null);
    setChoice(next);
    setDrawingOpen(next === "draw" && !(value.mode === "set" && value.fileName === DRAWN_GEOMETRY));
    if (next === "keep" || next === "remove") onChange({ mode: next });
  };

  const drawnValue = value.mode === "set" && value.fileName === DRAWN_GEOMETRY ? value.geometry : null;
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
            aria-checked={choice === mode}
            onClick={() => select(mode)}
            className={cn(
              "rounded-md border px-2.5 py-1 text-xs transition-colors",
              choice === mode ? "border-accent/60 bg-accent/10 text-accent" : "border-border text-muted hover:bg-surface-hover",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {choice === "draw" &&
        (drawing ? (
          <BoundaryDrawingTool
            initial={drawnValue ?? existingGeometry ?? null}
            color={color}
            onDone={(geometry) => {
              onChange({ mode: "set", geometry, fileName: DRAWN_GEOMETRY });
              setDrawingOpen(false);
            }}
            onCancel={() => {
              setDrawingOpen(false);
              if (!drawnValue) {
                setChoice("keep");
                onChange({ mode: "keep" });
              }
            }}
          />
        ) : (
          drawnValue && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs">
              <span className="flex items-center gap-2 text-muted">
                <PenLine className="size-4 shrink-0" aria-hidden />
                <span>
                  <span className="text-foreground">{DRAWN_GEOMETRY}</span> — {drawnValue.type}, {countVertices(drawnValue)} sommets
                </span>
              </span>
              <button type="button" onClick={() => setDrawingOpen(true)} className="shrink-0 text-accent hover:underline">
                Modifier
              </button>
            </div>
          )
        ))}

      {choice === "file" && (
        <label
          htmlFor={inputId}
          className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted hover:border-accent/60"
        >
          <FileUp className="size-4 shrink-0" aria-hidden />
          {value.mode === "set" && value.fileName !== DRAWN_GEOMETRY ? (
            <span>
              <span className="text-foreground">{value.fileName}</span> — {value.geometry.type}, {countVertices(value.geometry)} sommets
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
