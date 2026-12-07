"use client";

import { CheckCircle2, Save } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { useAsync } from "@/hooks/useAsync";
import { HttpError } from "@/lib/http";
import { getContestSettings, updateContestSettings } from "@/services/contestService";
import type { ContestSettings } from "@/types/contest";

import { messageOf } from "./contestStaffUtils";

type NumericKey = "gps_tolerance_m" | "max_photos_per_participant" | "max_team_members" | "majority_age" | "min_scores_per_photo";

/** Labels and bounds mirror ContestSettingKey (the API validates again). */
const NUMERIC_FIELDS: { key: NumericKey; label: string; hint: string; min: number; max: number }[] = [
  { key: "max_photos_per_participant", label: "Plafond de photos par participant", hint: "Photos comptées (à modérer, à corriger, validées).", min: 1, max: 100 },
  { key: "max_team_members", label: "Membres maximum par équipe", hint: "Question Q3.", min: 1, max: 20 },
  { key: "gps_tolerance_m", label: "Tolérance GPS (mètres)", hint: "Distance permise hors des limites de la commune.", min: 0, max: 500 },
  { key: "majority_age", label: "Âge de la majorité", hint: "En dessous, une autorisation parentale est demandée (Q13).", min: 12, max: 21 },
  { key: "min_scores_per_photo", label: "Notes minimum par photo avant la clôture", hint: "Question Q10.", min: 1, max: 20 },
];

/**
 * « Concours : paramètres » (administrators). Only the changed values are sent; every change
 * is journaled by the API. Opening and closing the scoring stays in « notation et classement ».
 */
export function ContestSettingsPanel() {
  const [version, setVersion] = useState(0);
  const [saved, setSaved] = useState(false);
  const loader = useCallback((signal: AbortSignal) => getContestSettings(signal), []);
  const { state } = useAsync(loader, version);

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement…</p>;
  if (state.status === "error") return <p className="text-xs text-danger">{state.error.message}</p>;

  return (
    <SettingsForm
      key={version}
      initial={state.data}
      saved={saved}
      onChange={() => setSaved(false)}
      onSaved={() => {
        setSaved(true);
        setVersion((value) => value + 1);
      }}
    />
  );
}

function SettingsForm({ initial, saved, onChange, onSaved }: { initial: ContestSettings; saved: boolean; onChange: () => void; onSaved: () => void }) {
  const [values, setValues] = useState<ContestSettings>(initial);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);

  const edit = (patch: Partial<ContestSettings>) => {
    onChange();
    setValues((current) => ({ ...current, ...patch }));
  };

  const changes = (Object.keys(values) as (keyof ContestSettings)[]).filter((key) => key !== "judging_open" && values[key] !== initial[key]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (changes.length === 0) return;
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await updateContestSettings(Object.fromEntries(changes.map((key) => [key, values[key]])));
      onSaved();
    } catch (failure) {
      if (failure instanceof HttpError) setErrors(failure.fieldErrors);
      setMessage(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3 text-xs">
      {NUMERIC_FIELDS.map((field) => (
        <FormField key={field.key} label={field.label} hint={field.hint} errors={errors[field.key]}>
          {(props) => (
          <input
            {...props}
            type="number"
            min={field.min}
            max={field.max}
            required
            value={values[field.key]}
            onChange={(event) => edit({ [field.key]: event.target.value === "" ? values[field.key] : Number(event.target.value) })}
            className={INPUT_CLASS}
          />
          )}
        </FormField>
      ))}
      <FormField label="Version du règlement" hint="Acceptée à l'inscription ; « provisoire » tant qu'elle est vide." errors={errors.rules_version}>
        {(props) => (
        <input
          {...props}
          type="text"
          maxLength={50}
          value={values.rules_version ?? ""}
          onChange={(event) => edit({ rules_version: event.target.value === "" ? null : event.target.value })}
          className={INPUT_CLASS}
        />
        )}
      </FormField>
      <p className="text-muted">Notation : {initial.judging_open ? "ouverte" : "close"} (à changer dans « Concours : notation et classement »).</p>

      {message && (
        <p role="alert" className="text-danger">
          {message}
        </p>
      )}
      {saved && changes.length === 0 && (
        <p className="flex items-center gap-1 text-success">
          <CheckCircle2 className="size-3.5" aria-hidden />
          Paramètres enregistrés.
        </p>
      )}
      <Button type="submit" variant="primary" icon={Save} disabled={busy || changes.length === 0} className="px-3 py-1.5 text-xs">
        {busy ? "Enregistrement…" : changes.length > 0 ? `Enregistrer (${changes.length})` : "Enregistrer"}
      </Button>
    </form>
  );
}
