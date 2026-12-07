"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { cn } from "@/lib/cn";
import { getContestDashboard, listContestCities } from "@/services/contestService";
import type { ContestDashboard, SubmissionStatus } from "@/types/contest";

import { formatDate } from "./contestStaffUtils";

/** Status order and labels of the photos (one hue: the bar length carries the number). */
const PHOTO_STATUSES: { id: SubmissionStatus; label: string }[] = [
  { id: "submitted", label: "À modérer" },
  { id: "correction_requested", label: "À corriger" },
  { id: "validated", label: "Validées" },
  { id: "rejected", label: "Rejetées" },
  { id: "withdrawn", label: "Retirées" },
  { id: "refused", label: "Refusées au contrôle" },
];

const number = (value: number) => value.toLocaleString("fr-FR");
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/**
 * « Concours : tableau de bord » (pilots and administrators): read-only figures of the whole
 * country (question Q20) or of one city. Aggregates only, never a name.
 */
export function ContestDashboardPanel() {
  const [cityId, setCityId] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const citiesLoader = useCallback((signal: AbortSignal) => listContestCities(signal), []);
  const { state: cities } = useAsync(citiesLoader, 0);
  const loader = useCallback((signal: AbortSignal) => getContestDashboard(cityId, signal), [cityId]);
  const { state } = useAsync(loader, version);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-end gap-2">
        <label className="flex-1 space-y-1">
          <span className="block font-medium text-muted">Périmètre</span>
          <select value={cityId ?? ""} onChange={(event) => setCityId(event.target.value ? Number(event.target.value) : null)} className={INPUT_CLASS}>
            <option value="">Tout le pays</option>
            {cities.status === "success" &&
              cities.data.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
          </select>
        </label>
        <Button icon={RefreshCw} onClick={() => setVersion((value) => value + 1)} className="px-2 py-1.5 text-xs">
          Actualiser
        </Button>
      </div>

      {state.status === "loading" && <p className="text-muted">Chargement des chiffres…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" && (
        <>
          <Overview data={state.data.data} />
          <p className="text-muted">Chiffres au {formatDate(state.data.meta.generated_at)}.</p>
        </>
      )}
    </div>
  );
}

function Overview({ data }: { data: ContestDashboard }) {
  const { totals, places, photos, judging } = data;
  const photoTotal = PHOTO_STATUSES.reduce((sum, status) => sum + photos[status.id], 0);
  const photoMax = Math.max(1, ...PHOTO_STATUSES.map((status) => photos[status.id]));

  return (
    <>
      <section aria-label="Chiffres clés" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile value={totals.participants} label="inscrits" detail={`${number(totals.minors)} mineur(s)`} />
        <Tile value={totals.consents_pending} label="autorisation(s) parentale(s) en attente" warn={totals.consents_pending > 0} />
        <Tile value={totals.teams} label="équipe(s)" detail={`${number(totals.in_team)} en équipe · ${number(totals.solo)} seul(s)`} />
        <Tile value={photoTotal} label="photo(s) reçue(s)" detail={`${number(photos.validated)} validée(s)`} />
      </section>

      <section aria-label="Places et couverture" className="space-y-3 rounded-md border border-border p-3">
        <Meter label="Places réservées" value={places.reserved} max={places.offered} text={`${number(places.reserved)} / ${number(places.offered)} places`} />
        <Meter
          label="Communes couvertes (au moins une photo validée)"
          value={places.communes_covered}
          max={places.communes_open}
          text={`${number(places.communes_covered)} / ${number(places.communes_open)} commune(s) ouverte(s)`}
        />
        <Meter label="Photos validées notées par assez de jurés" value={judging.fully_scored} max={judging.validated} text={`${number(judging.fully_scored)} / ${number(judging.validated)} (minimum ${judging.minimum} note(s))`} />
        <p className="text-muted">
          {number(places.communes_open)} commune(s) ouverte(s) sur {number(places.communes_total)} · {number(totals.with_reservation)} inscrit(s) avec une réservation · notation{" "}
          {judging.open ? "ouverte" : "close"}
        </p>
      </section>

      <section aria-label="Photos par statut" className="space-y-1.5">
        <h3 className="font-semibold">Photos par statut</h3>
        <ul className="space-y-1">
          {PHOTO_STATUSES.map((status) => (
            <li key={status.id} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-2">
              <span className="truncate text-muted">{status.label}</span>
              <span className="h-3 overflow-hidden rounded-r bg-surface-hover">
                <span className="block h-full rounded-r bg-accent" style={{ width: `${(photos[status.id] / photoMax) * 100}%` }} />
              </span>
              <span className="text-right font-mono">{number(photos[status.id])}</span>
            </li>
          ))}
        </ul>
      </section>

      <Registrations days={data.registrations} />
      <CityTable rows={data.by_city} />
      <CommuneTable rows={data.by_commune} />
      <SchoolTable rows={data.by_school} />
    </>
  );
}

function Tile({ value, label, detail, warn = false }: { value: number; label: string; detail?: string; warn?: boolean }) {
  return (
    <div className="space-y-0.5 rounded-md border border-border p-2">
      <p className={cn("flex items-center gap-1 text-xl font-semibold", warn && "text-warning")}>
        {warn && <AlertTriangle className="size-4" aria-label="À traiter" />}
        {number(value)}
      </p>
      <p className="text-muted">{label}</p>
      {detail && <p className="text-muted">{detail}</p>}
    </div>
  );
}

function Meter({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const ratio = percent(value, max);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <span className="font-mono font-semibold">{ratio} %</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-hover" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, ratio)}%` }} />
      </div>
      <p className="text-muted">{text}</p>
    </div>
  );
}

/** Registrations per day over 30 days: bars with a hover tooltip, and the same data as a table. */
function Registrations({ days }: { days: ContestDashboard["registrations"] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((day) => day.count));
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const label = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const active = hovered !== null ? days[hovered] : null;

  return (
    <section aria-label="Inscriptions par jour" className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">Inscriptions sur {days.length} jours</h3>
        <span className="text-muted">{active ? `${label(active.date)} : ${number(active.count)}` : `${number(total)} au total`}</span>
      </div>
      <div className="flex h-24 items-end gap-0.5 border-b border-border" onMouseLeave={() => setHovered(null)} aria-hidden>
        {days.map((day, index) => (
          <div key={day.date} className="flex h-full flex-1 items-end" onMouseEnter={() => setHovered(index)} title={`${label(day.date)} : ${day.count}`}>
            <div
              className={cn("w-full rounded-t-[4px] bg-accent", hovered !== null && hovered !== index && "opacity-50")}
              style={{ height: day.count > 0 ? `${Math.max(4, (day.count / max) * 100)}%` : "0" }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-muted" aria-hidden>
        <span>{days[0] && label(days[0].date)}</span>
        <span>{days.at(-1) && label(days.at(-1)!.date)}</span>
      </div>
      <details>
        <summary className="cursor-pointer text-muted">Voir le tableau</summary>
        <table className="mt-1 w-full">
          <thead className="text-muted">
            <tr>
              <th className="text-left font-medium">Jour</th>
              <th className="text-right font-medium">Inscriptions</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <td>{label(day.date)}</td>
                <td className="text-right font-mono">{day.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function Table({ title, head, children }: { title: string; head: string[]; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-1.5">
      <h3 className="font-semibold">{title}</h3>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-left">
          <thead className="bg-surface-hover text-muted">
            <tr>
              {head.map((cell, index) => (
                <th key={cell} className={cn("px-2 py-1.5 font-medium", index > 0 && "text-right")}>
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}

function CityTable({ rows }: { rows: ContestDashboard["by_city"] }) {
  return (
    <Table title="Inscriptions par ville" head={["Ville", "Inscrits", "En attente", "Équipes", "Places", "Validées"]}>
      {rows.map((city) => (
        <tr key={city.id} className="border-t border-border">
          <td className="px-2 py-1.5">
            <span className="flex flex-wrap items-center gap-1">
              {city.name}
              {!city.registration_open && <StatusBadge tone="neutral">Fermée</StatusBadge>}
            </span>
          </td>
          <td className="px-2 py-1.5 text-right font-mono">{number(city.participants)}</td>
          <td className={cn("px-2 py-1.5 text-right font-mono", city.consents_pending > 0 && "text-warning")}>{number(city.consents_pending)}</td>
          <td className="px-2 py-1.5 text-right font-mono">{number(city.teams)}</td>
          <td className="px-2 py-1.5 text-right font-mono">
            {number(city.places_reserved)}/{number(city.places_offered)}
          </td>
          <td className="px-2 py-1.5 text-right font-mono">{number(city.photos_validated)}</td>
        </tr>
      ))}
    </Table>
  );
}

function CommuneTable({ rows }: { rows: ContestDashboard["by_commune"] }) {
  if (rows.length === 0) return <p className="text-muted">Aucune commune dans ce périmètre.</p>;
  return (
    <Table title="Réservations par commune" head={["Commune", "Réservées", "Remplissage", "Envoyées", "Validées"]}>
      {rows.map((commune) => (
        <tr key={commune.id} className="border-t border-border">
          <td className="px-2 py-1.5">
            <span className="flex flex-wrap items-center gap-1">
              {commune.name}
              <span className="text-muted">· {commune.city}</span>
              {!commune.is_open && <StatusBadge tone="neutral">Fermée</StatusBadge>}
            </span>
          </td>
          <td className="px-2 py-1.5 text-right font-mono">
            {number(commune.reserved)}/{number(commune.capacity)}
          </td>
          <td className="px-2 py-1.5">
            <span className="ml-auto block h-1.5 w-16 overflow-hidden rounded-full bg-surface-hover" aria-label={`${percent(commune.reserved, commune.capacity)} % des places`}>
              <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, percent(commune.reserved, commune.capacity))}%` }} />
            </span>
          </td>
          <td className="px-2 py-1.5 text-right font-mono">{number(commune.photos_sent)}</td>
          <td className="px-2 py-1.5 text-right font-mono">{number(commune.photos_validated)}</td>
        </tr>
      ))}
    </Table>
  );
}

function SchoolTable({ rows }: { rows: ContestDashboard["by_school"] }) {
  if (rows.length === 0) return <p className="text-muted">Aucun inscrit pour le moment.</p>;
  return (
    <Table title="Participation par établissement" head={["Établissement", "Inscrits", "Équipes", "Validées"]}>
      {rows.map((school) => (
        <tr key={`${school.id ?? "none"}-${school.city}`} className="border-t border-border">
          <td className="px-2 py-1.5">
            {school.name ?? <span className="italic text-muted">Sans établissement</span>}
            <span className="text-muted"> · {school.city}</span>
          </td>
          <td className="px-2 py-1.5 text-right font-mono">{number(school.participants)}</td>
          <td className="px-2 py-1.5 text-right font-mono">{number(school.teams)}</td>
          <td className="px-2 py-1.5 text-right font-mono">{number(school.photos_validated)}</td>
        </tr>
      ))}
    </Table>
  );
}
