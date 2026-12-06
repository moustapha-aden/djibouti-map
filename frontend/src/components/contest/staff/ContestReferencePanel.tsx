"use client";

import { MapPin, Plus, Search, Trash2, Upload } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { Switch } from "@/components/ui/Switch";
import { useAsync } from "@/hooks/useAsync";
import { toError } from "@/lib/http";
import {
  createContestSchool,
  deleteContestSchool,
  importContestSchools,
  listContestCities,
  listContestCommunes,
  listContestSchools,
  listOsmSchoolCandidates,
  updateContestCity,
} from "@/services/contestService";
import type { ContestCity, ContestSchool, OsmSchoolCandidate } from "@/types/contest";

import { ContestCityPicker } from "./ContestCityPicker";
import { splitErrors } from "./staffHelpers";

const loadCities = (signal: AbortSignal) => listContestCities(signal);

/** Cities of the contest: registrations opened city by city. */
function CityList({ cities, onChanged }: { cities: ContestCity[]; onChanged: () => void }) {
  const [message, setMessage] = useState<string | null>(null);

  const toggle = async (city: ContestCity, open: boolean) => {
    setMessage(null);
    try {
      await updateContestCity(city.id, { registration_open: open });
      onChanged();
    } catch (failure) {
      setMessage(toError(failure).message);
    }
  };

  return (
    <section className="space-y-2" aria-label="Villes du concours">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Villes et inscriptions</h3>
      <ul className="divide-y divide-border rounded-md border border-border">
        {cities.map((city) => (
          <li key={city.id} className="px-1 py-1">
            <Switch
              label={city.name}
              description={`${city.communes_count ?? 0} commune(s) · ${city.schools_count ?? 0} établissement(s) · ${city.published_sectors_count ?? 0} secteur(s) publié(s) · inscriptions ${city.registration_open ? "ouvertes" : "fermées"}`}
              checked={city.registration_open}
              onChange={(open) => void toggle(city, open)}
            />
          </li>
        ))}
      </ul>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
    </section>
  );
}

/** Adds a school by hand (name and commune). */
function SchoolForm({ cityId, onSaved }: { cityId: number; onSaved: () => void }) {
  const communesLoader = useCallback((signal: AbortSignal) => listContestCommunes(cityId, signal), [cityId]);
  const { state: communes } = useAsync(communesLoader);
  const [name, setName] = useState("");
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      await createContestSchool({ name: name.trim(), city_id: cityId, district_id: districtId });
      setName("");
      onSaved();
    } catch (failure) {
      const { fields, message: general } = splitErrors(failure);
      setErrors(fields);
      setMessage(general);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-2 rounded-md border border-border p-2.5" noValidate aria-label="Ajouter un établissement">
      <FormField label="Nom de l'établissement" required errors={errors.name}>
        {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} maxLength={200} />}
      </FormField>
      <FormField label="Commune" errors={errors.district_id}>
        {(control) => (
          <select {...control} value={districtId ?? ""} onChange={(event) => setDistrictId(event.target.value ? Number(event.target.value) : null)} className={INPUT_CLASS}>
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
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      <Button type="submit" variant="primary" icon={Plus} disabled={saving || name.trim() === ""} className="w-full">
        {saving ? "Ajout…" : "Ajouter"}
      </Button>
    </form>
  );
}

/** Named education facilities of the map (OpenStreetMap) in the city, not yet listed. */
function OsmSuggestions({ cityId, onAdded }: { cityId: number; onAdded: () => void }) {
  const [candidates, setCandidates] = useState<OsmSchoolCandidate[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    setMessage(null);
    try {
      setCandidates(await listOsmSchoolCandidates(cityId));
    } catch (failure) {
      setMessage(toError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  const add = async (candidate: OsmSchoolCandidate) => {
    setBusy(true);
    setMessage(null);
    try {
      await createContestSchool({ city_id: cityId, facility_id: candidate.facility_id, source: "OpenStreetMap (équipements de la carte)" });
      setCandidates((current) => current?.filter((item) => item.facility_id !== candidate.facility_id) ?? null);
      onAdded();
    } catch (failure) {
      const { fields, message: general } = splitErrors(failure);
      setMessage(general ?? Object.values(fields).flat().join(" "));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button icon={MapPin} onClick={() => void load()} disabled={busy} className="w-full">
        {candidates ? "Actualiser les suggestions de la carte" : "Suggestions depuis la carte (OpenStreetMap)"}
      </Button>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      {candidates && candidates.length === 0 && <p className="text-xs text-muted">Aucun établissement nommé de la carte à ajouter dans cette ville.</p>}
      {candidates && candidates.length > 0 && (
        <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-md border border-border" aria-label="Suggestions OpenStreetMap">
          {candidates.map((candidate) => (
            <li key={candidate.facility_id} className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs">
              <span className="min-w-0">
                <span className="block truncate font-medium">{candidate.name}</span>
                {candidate.subcategory && <span className="text-muted">{candidate.subcategory}</span>}
              </span>
              <button type="button" disabled={busy} onClick={() => void add(candidate)} className="shrink-0 rounded px-2 py-1 text-accent hover:bg-surface-hover">
                Ajouter
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** CSV import (list of the ministry): all or nothing, existing schools are skipped. */
function SchoolImport({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) {
      setErrors({ file: ["Choisissez un fichier CSV."] });
      return;
    }
    setBusy(true);
    setErrors({});
    setMessage(null);
    setResult(null);
    try {
      const imported = await importContestSchools(file, source.trim());
      setResult(`${imported.created} établissement(s) ajouté(s), ${imported.skipped} déjà présent(s).`);
      onImported();
    } catch (failure) {
      const { fields, message: general } = splitErrors(failure);
      setErrors(fields);
      setMessage(general);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-2 rounded-md border border-border p-2.5" noValidate aria-label="Importer une liste d'établissements">
      <p className="text-xs text-muted">
        Fichier CSV avec les colonnes <code>nom</code>, <code>ville</code> et <code>commune</code> (facultative), séparées par « ; » ou « , ». Une seule ligne invalide
        et rien n&apos;est importé.
      </p>
      <FormField label="Fichier CSV" required errors={errors.file}>
        {(control) => <input {...control} type="file" accept=".csv,text/csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full text-xs" />}
      </FormField>
      <FormField label="Source" required errors={errors.source} hint="Par exemple : liste du MENFOP du 15/01/2027.">
        {(control) => <input {...control} value={source} onChange={(event) => setSource(event.target.value)} className={INPUT_CLASS} maxLength={255} />}
      </FormField>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      {result && <p className="text-xs text-success">{result}</p>}
      <Button type="submit" icon={Upload} disabled={busy} className="w-full">
        {busy ? "Import…" : "Importer"}
      </Button>
    </form>
  );
}

function SchoolList({ cityId, refreshKey, onChanged }: { cityId: number; refreshKey: number; onChanged: () => void }) {
  const [q, setQ] = useState("");
  const loader = useCallback((signal: AbortSignal) => listContestSchools({ cityId, q }, signal), [cityId, q]);
  const { state } = useAsync(loader, refreshKey);
  const [message, setMessage] = useState<string | null>(null);

  const remove = async (school: ContestSchool) => {
    if (!window.confirm(`Retirer « ${school.name} » de la liste des établissements ?`)) return;
    setMessage(null);
    try {
      await deleteContestSchool(school.id);
      onChanged();
    } catch (failure) {
      setMessage(toError(failure).message);
    }
  };

  return (
    <div className="space-y-2">
      <label className="relative block">
        <span className="sr-only">Rechercher un établissement</span>
        <Search className="absolute left-2.5 top-2 size-4 text-muted" aria-hidden />
        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Rechercher…" className={`${INPUT_CLASS} pl-8`} />
      </label>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {state.status === "error" && <p className="text-xs text-danger">{state.error.message}</p>}
      {state.status === "success" && state.data.length === 0 && <p className="text-xs text-muted">Aucun établissement.</p>}
      {state.status === "success" && state.data.length > 0 && (
        <ul className="divide-y divide-border" aria-label="Établissements">
          {state.data.map((school) => (
            <li key={school.id} className="flex items-start justify-between gap-2 py-1.5 text-xs">
              <span className="min-w-0">
                <span className="block font-medium">{school.name}</span>
                <span className="text-muted">
                  {school.district?.name ?? "Commune non précisée"}
                  {school.location ? " · sur la carte" : ""}
                  {school.source ? ` · ${school.source}` : ""}
                </span>
              </span>
              <button type="button" aria-label={`Retirer ${school.name}`} onClick={() => void remove(school)} className="shrink-0 rounded p-1.5 text-muted hover:text-danger">
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Reference data of the contest (administrators): cities and their registrations, schools
 * (added by hand, from the map's OpenStreetMap facilities or from the ministry's CSV list).
 */
export function ContestReferencePanel() {
  const [citiesVersion, setCitiesVersion] = useState(0);
  const { state: cities } = useAsync(loadCities, citiesVersion);
  const [cityId, setCityId] = useState<number | null>(null);
  const [schoolsVersion, setSchoolsVersion] = useState(0);

  const schoolsChanged = () => {
    setSchoolsVersion((value) => value + 1);
    setCitiesVersion((value) => value + 1);
  };

  return (
    <div className="space-y-5">
      {cities.status === "success" && cities.data.length > 0 && <CityList cities={cities.data} onChanged={() => setCitiesVersion((value) => value + 1)} />}

      <section className="space-y-3" aria-label="Établissements scolaires">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Établissements scolaires</h3>
        <ContestCityPicker cities={cities} value={cityId} onChange={setCityId} />
        {cityId !== null && (
          <>
            <SchoolList key={cityId} cityId={cityId} refreshKey={schoolsVersion} onChanged={schoolsChanged} />
            <details className="space-y-2">
              <summary className="cursor-pointer text-xs font-medium text-accent">Ajouter des établissements</summary>
              <div className="space-y-3 pt-2">
                <SchoolForm key={`form-${cityId}`} cityId={cityId} onSaved={schoolsChanged} />
                <OsmSuggestions key={`osm-${cityId}`} cityId={cityId} onAdded={schoolsChanged} />
                <SchoolImport onImported={schoolsChanged} />
              </div>
            </details>
          </>
        )}
      </section>
    </div>
  );
}
