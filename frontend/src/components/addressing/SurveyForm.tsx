"use client";

import { Camera, Crosshair, Hand, LocateFixed, Save, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { suggestNextNumbers, type SurveyPoint } from "@/hooks/useFieldSurvey";
import { cn } from "@/lib/cn";
import { toError } from "@/lib/http";
import { compressPhoto, newClientUuid } from "@/lib/offline/surveyStore";
import type { Street, SurveyDraft } from "@/types/addressing";

/** Phone-friendly inputs: 16 px text (no zoom on iOS) and taller touch targets. */
const TOUCH_INPUT = INPUT_CLASS.replace("py-1.5 text-sm", "py-2.5 text-base md:py-1.5 md:text-sm");
const TOUCH_BUTTON = "py-2.5 md:py-1.5";

/** Where the door point comes from. */
type PointSource = "gps" | "gps-fixed" | "map";

export interface MapPicking {
  /** Waits for a touch / click on the map. */
  start: (onPick: (location: { longitude: number; latitude: number }) => void) => void;
  cancel: () => void;
  active: boolean;
}

interface SurveyFormProps {
  gps: { fix: SurveyPoint | null; error: string | null };
  streets: Street[];
  streetsFrom: "network" | "cache" | null;
  onSave: (draft: SurveyDraft) => Promise<void>;
  /** On the map site: the door can also be touched on the map. */
  mapPicking?: MapPicking;
  /** Called with the current door point (to show it on the map). */
  onPointChange?: (point: SurveyPoint | null) => void;
}

function accuracyTone(accuracy: number): string {
  if (accuracy <= 10) return "text-success";
  if (accuracy <= 30) return "text-warning";
  return "text-danger";
}

/**
 * One door survey: location (GPS, or touched on the map), street, number, notes and photo.
 * Saved on the phone first; sending is done separately (works without network).
 */
export function SurveyForm({ gps, streets, streetsFrom, onSave, mapPicking, onPointChange }: SurveyFormProps) {
  const [source, setSource] = useState<PointSource>("gps");
  const [fixed, setFixed] = useState<SurveyPoint | null>(null);
  const [streetId, setStreetId] = useState<number | null>(null);
  const [number, setNumber] = useState("");
  const [lastNumber, setLastNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [saving, setSaving] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const point = source === "gps" ? gps.fix : fixed;

  useEffect(() => {
    onPointChange?.(point);
  }, [point, onPointChange]);

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const pickOnMap = () => {
    setMessage(null);
    mapPicking?.start(({ longitude, latitude }) => {
      setFixed({ longitude, latitude, accuracy: null });
      setSource("map");
    });
  };

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressPhoto(file);
      setPhoto(compressed);
      setPhotoPreview(URL.createObjectURL(compressed));
    } catch (failure) {
      setMessage({ text: toError(failure).message, tone: "error" });
    }
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    if (!point) {
      setMessage({
        text: mapPicking
          ? "Placez la porte : touchez-la sur la carte, ou attendez la position GPS."
          : "Attendez la position GPS (ou appuyez sur « Fixer la position » devant la porte).",
        tone: "error",
      });
      return;
    }
    setSaving(true);
    try {
      await onSave({
        client_uuid: newClientUuid(),
        street_id: streetId,
        number: number.trim(),
        longitude: point.longitude,
        latitude: point.latitude,
        accuracy_m: point.accuracy === null ? null : Math.round(point.accuracy * 10) / 10,
        notes: notes.trim(),
        surveyed_at: new Date().toISOString(),
        photo,
        sync: { state: "pending" },
      });
      // Next door: same street, location and number to set again.
      setLastNumber(number.trim());
      setNumber("");
      setNotes("");
      setPhoto(null);
      setPhotoPreview(null);
      setFixed(null);
      setSource("gps");
      if (photoInputRef.current) photoInputRef.current.value = "";
      setMessage({ text: "Relevé enregistré sur le téléphone.", tone: "ok" });
    } catch (failure) {
      setMessage({ text: `Enregistrement local impossible : ${toError(failure).message}`, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  const suggestions = number ? [] : suggestNextNumbers(lastNumber);

  return (
    <form onSubmit={(event) => void handleSave(event)} className="space-y-3" noValidate aria-label="Nouveau relevé">
      {/* 1. The door */}
      <div className="space-y-2 rounded-lg border border-border p-2.5 text-xs" aria-live="polite">
        <p className="text-xs font-medium text-muted">Porte</p>
        {point ? (
          <p>
            <span className="font-mono">
              {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}
            </span>{" "}
            {point.accuracy === null ? (
              <span className="text-accent">· placée sur la carte</span>
            ) : (
              <>
                · précision <span className={`font-semibold ${accuracyTone(point.accuracy)}`}>± {Math.round(point.accuracy)} m</span>
                {source === "gps-fixed" && <span className="text-accent"> · position fixée</span>}
              </>
            )}
          </p>
        ) : (
          <p className="text-muted">{gps.error ?? "Recherche de la position GPS…"}</p>
        )}
        {mapPicking?.active ? (
          <div className="flex items-center gap-2 rounded-md bg-accent/10 p-2 text-accent">
            <Hand className="size-4 shrink-0" aria-hidden />
            <span className="flex-1">Touchez la maison sur la carte.</span>
            <Button icon={X} variant="ghost" onClick={mapPicking.cancel} className="px-2 py-1 text-xs">
              Annuler
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {source === "gps" ? (
              <Button icon={Crosshair} disabled={!gps.fix} onClick={() => gps.fix && (setFixed(gps.fix), setSource("gps-fixed"))} className={TOUCH_BUTTON}>
                Fixer le GPS
              </Button>
            ) : (
              <Button icon={LocateFixed} onClick={() => (setFixed(null), setSource("gps"))} className={TOUCH_BUTTON}>
                Suivre le GPS
              </Button>
            )}
            {mapPicking && (
              <Button icon={Hand} onClick={pickOnMap} className={TOUCH_BUTTON}>
                Toucher la carte
              </Button>
            )}
          </div>
        )}
        {point?.accuracy != null && point.accuracy > 30 && (
          <p className="text-warning">
            Précision faible : attendez à découvert{mapPicking ? ", ou touchez la maison sur l'image satellite" : ""}.
          </p>
        )}
      </div>

      {/* 2. Street and number */}
      <FormField
        label="Rue"
        hint={
          streetsFrom === "cache"
            ? "Liste enregistrée sur le téléphone (hors ligne)."
            : streets.length === 0
              ? "Aucune rue enregistrée : laissez vide, le gestionnaire rattachera l'adresse."
              : undefined
        }
      >
        {(control) => (
          <select {...control} value={streetId ?? ""} onChange={(event) => setStreetId(event.target.value ? Number(event.target.value) : null)} className={TOUCH_INPUT}>
            <option value="">— Rue inconnue —</option>
            {streets.map((street) => (
              <option key={street.id} value={street.id}>
                {street.name} ({street.code})
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField label="Numéro de la maison" hint="Ex. « 12 », « 12 bis ». Laissez vide si la porte n'a pas encore de numéro.">
        {(control) => (
          <div className="space-y-2">
            <input
              {...control}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              inputMode="text"
              autoComplete="off"
              maxLength={20}
              placeholder="N°"
              className={cn(TOUCH_INPUT, "font-semibold")}
            />
            {suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <span>Précédent : {lastNumber} →</span>
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setNumber(suggestion)}
                    className="rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-foreground hover:bg-surface-hover"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </FormField>

      <FormField label="Remarques" hint="Repère visuel de la porte. Aucune information sur les occupants.">
        {(control) => <textarea {...control} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} rows={2} className={TOUCH_INPUT} />}
      </FormField>

      {/* 3. Photo */}
      <div className="space-y-2">
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border px-3 py-2.5 text-sm text-muted hover:bg-surface-hover">
          <Camera className="size-4" aria-hidden />
          {photo ? "Changer la photo de la porte" : "Photo de la porte"}
          <input ref={photoInputRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => void handlePhoto(event.target.files?.[0])} />
        </label>
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, not an optimisable asset */}
        {photoPreview && <img src={photoPreview} alt="Aperçu de la photo de la porte" className="max-h-40 w-full rounded-md object-cover" />}
      </div>

      {message && (
        <p role="status" className={cn("text-xs", message.tone === "ok" ? "text-success" : "text-danger")}>
          {message.text}
        </p>
      )}
      <Button type="submit" variant="primary" icon={Save} disabled={saving} className={cn("w-full", TOUCH_BUTTON)}>
        Enregistrer le relevé
      </Button>
    </form>
  );
}
