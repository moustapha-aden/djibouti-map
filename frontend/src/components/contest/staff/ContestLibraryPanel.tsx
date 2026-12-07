"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, Download, ImageOff, RotateCcw, Search, Undo2, XCircle } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { CONTEST_CATEGORIES } from "@/config/contest";
import { useAsync } from "@/hooks/useAsync";
import { usePrivateImage } from "@/hooks/usePrivateImage";
import { downloadAdminSubmissions, listAdminSubmissions, listContestCities, reinstateSubmission, withdrawSubmission } from "@/services/contestService";
import type { AdminSubmission, AdminSubmissionFilters, SubmissionCategory, SubmissionStatus } from "@/types/contest";

import { formatDate, formatScore, messageOf } from "./contestStaffUtils";

const STATUSES: { id: SubmissionStatus; label: string; tone: StatusTone }[] = [
  { id: "submitted", label: "À modérer", tone: "warning" },
  { id: "correction_requested", label: "À corriger", tone: "warning" },
  { id: "validated", label: "Validées", tone: "success" },
  { id: "rejected", label: "Rejetées", tone: "danger" },
  { id: "withdrawn", label: "Retirées", tone: "neutral" },
  { id: "refused", label: "Refusées (contrôle)", tone: "danger" },
];

const WITHDRAWABLE: SubmissionStatus[] = ["submitted", "validated", "correction_requested"];

function toneOf(status: SubmissionStatus): StatusTone {
  return STATUSES.find((item) => item.id === status)?.tone ?? "neutral";
}

function Thumb({ url, alt }: { url: string | null; alt: string }) {
  const src = usePrivateImage(url);
  return (
    <span className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-md bg-surface-hover">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie
        <img src={src} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <ImageOff className="size-5 text-muted" aria-hidden />
      )}
    </span>
  );
}

/**
 * « Concours : photothèque » (administrators): every photo with its author, filters, CSV export,
 * withdrawal (with a reason) and reinstatement. Authors are never shown to moderators or jurors.
 */
export function ContestLibraryPanel() {
  const [filters, setFilters] = useState<AdminSubmissionFilters>({ status: "", category: "", city_id: null, q: "", page: 1 });
  const [search, setSearch] = useState("");
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<AdminSubmission | null>(null);
  const [error, setError] = useState<string | null>(null);
  const citiesLoader = useCallback((signal: AbortSignal) => listContestCities(signal), []);
  const { state: cities } = useAsync(citiesLoader, 0);
  const loader = useCallback((signal: AbortSignal) => listAdminSubmissions(filters, signal), [filters]);
  const { state } = useAsync(loader, version);

  const update = (patch: Partial<AdminSubmissionFilters>) => setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    update({ q: search.trim() });
  };

  const download = async () => {
    setError(null);
    try {
      await downloadAdminSubmissions(filters);
    } catch (failure) {
      setError(messageOf(failure));
    }
  };

  if (selected) {
    return (
      <SubmissionDetail
        submission={selected}
        onBack={() => setSelected(null)}
        onChanged={(next) => {
          setSelected(next);
          setVersion((value) => value + 1);
        }}
      />
    );
  }

  const counts = state.status === "success" ? state.data.meta.counts : {};
  const total = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <div className="space-y-3 text-xs">
      <form onSubmit={submitSearch} className="flex gap-2">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Titre, nom, pseudonyme, équipe…"
          aria-label="Rechercher une photo"
          className={INPUT_CLASS}
        />
        <Button type="submit" icon={Search} className="px-2 py-1.5 text-xs">
          Chercher
        </Button>
      </form>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block font-medium text-muted">Ville</span>
          <select value={filters.city_id ?? ""} onChange={(event) => update({ city_id: event.target.value ? Number(event.target.value) : null })} className={INPUT_CLASS}>
            <option value="">Toutes</option>
            {cities.status === "success" &&
              cities.data.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block font-medium text-muted">Catégorie</span>
          <select value={filters.category ?? ""} onChange={(event) => update({ category: event.target.value as SubmissionCategory | "" })} className={INPUT_CLASS}>
            <option value="">Toutes</option>
            {CONTEST_CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label="Statut">
        <button
          type="button"
          aria-pressed={!filters.status}
          onClick={() => update({ status: "" })}
          className={!filters.status ? "rounded-full bg-accent px-2 py-1 font-medium text-canvas" : "rounded-full border border-border px-2 py-1 text-muted hover:text-foreground"}
        >
          Toutes ({total})
        </button>
        {STATUSES.map((status) => (
          <button
            key={status.id}
            type="button"
            aria-pressed={filters.status === status.id}
            onClick={() => update({ status: status.id })}
            className={filters.status === status.id ? "rounded-full bg-accent px-2 py-1 font-medium text-canvas" : "rounded-full border border-border px-2 py-1 text-muted hover:text-foreground"}
          >
            {status.label} ({counts[status.id] ?? 0})
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-muted">{state.status === "success" ? `${state.data.meta.total} photo(s)` : " "}</span>
        <Button icon={Download} onClick={() => void download()} className="px-2 py-1 text-xs">
          Exporter en CSV
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {state.status === "loading" && <p className="text-muted">Chargement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" && state.data.data.length === 0 && <p className="rounded-md border border-border p-3 text-muted">Aucune photo pour ces filtres.</p>}
      {state.status === "success" && state.data.data.length > 0 && (
        <>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {state.data.data.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => setSelected(item)} className="w-full space-y-1 rounded-md border border-border p-1.5 text-left hover:bg-surface-hover">
                  <Thumb url={item.thumbnail_url} alt={item.title} />
                  <p className="truncate font-medium" title={item.title}>
                    {item.title}
                  </p>
                  <p className="truncate text-muted">{item.team?.name ?? item.author?.name ?? "—"}</p>
                  <span className="flex items-center justify-between gap-1">
                    <StatusBadge tone={toneOf(item.status)}>{item.status_label}</StatusBadge>
                    {item.average_score !== null && <span className="font-mono">{formatScore(item.average_score)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {state.data.meta.last_page > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button icon={ChevronLeft} disabled={state.data.meta.current_page <= 1} onClick={() => update({ page: state.data.meta.current_page - 1 })} className="px-2 py-1 text-xs">
                Précédente
              </Button>
              <span className="text-muted">
                {state.data.meta.current_page} / {state.data.meta.last_page}
              </span>
              <Button icon={ChevronRight} disabled={state.data.meta.current_page >= state.data.meta.last_page} onClick={() => update({ page: state.data.meta.current_page + 1 })} className="px-2 py-1 text-xs">
                Suivante
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SubmissionDetail({ submission, onBack, onChanged }: { submission: AdminSubmission; onBack: () => void; onChanged: (next: AdminSubmission) => void }) {
  const photo = usePrivateImage(submission.photo_url);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<AdminSubmission>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await action());
      setReason("");
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = (event: FormEvent) => {
    event.preventDefault();
    if (!window.confirm("Retirer cette photo du concours ? Elle ne sera plus ni modérée ni notée.")) return;
    void run(() => withdrawSubmission(submission.id, reason.trim()));
  };

  const facts: [string, string][] = [
    ["Auteur", submission.author ? `${submission.author.name} (${submission.author.pseudonym})${submission.author.minor ? " · mineur" : ""}` : "—"],
    ["Établissement", submission.author?.school ?? "—"],
    ["Équipe", submission.team?.name ?? "Participant seul"],
    ["Lieu", [submission.city, submission.commune, submission.neighborhood].filter(Boolean).join(" · ") || "—"],
    ["Catégorie", submission.category_label],
    ["Prise le", formatDate(submission.captured_at)],
    ["Reçue le", `${formatDate(submission.received_at)} (version ${submission.revision})`],
    ["Note moyenne", submission.average_score !== null ? `${formatScore(submission.average_score)} / 30 (${submission.scores_count} note(s))` : "Pas encore notée"],
  ];

  return (
    <div className="space-y-3 text-xs">
      <Button icon={ArrowLeft} variant="ghost" onClick={onBack} className="px-2 py-1 text-xs">
        Retour à la photothèque
      </Button>
      <div className="flex items-center justify-center overflow-hidden rounded-md bg-surface-hover">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie
          <img src={photo} alt={submission.title} className="max-h-[22rem] w-full object-contain" />
        ) : (
          <span className="flex h-40 items-center text-muted">{submission.photo_url ? "Chargement de la photo…" : "Photo non conservée (refusée au contrôle automatique)."}</span>
        )}
      </div>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold">{submission.title}</h3>
        <StatusBadge tone={toneOf(submission.status)}>{submission.status_label}</StatusBadge>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {submission.refusal_reason && <p className="rounded-md bg-danger/10 px-2 py-1.5 text-danger">Refus automatique : {submission.refusal_reason}</p>}
      {submission.withdrawn_reason && <p className="rounded-md bg-surface-hover px-2 py-1.5">Raison du retrait : {submission.withdrawn_reason}</p>}

      {WITHDRAWABLE.includes(submission.status) && (
        <form onSubmit={withdraw} className="space-y-2 rounded-md border border-border p-2">
          <label className="block space-y-1">
            <span className="block font-medium">Retirer du concours</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={255} required minLength={3} placeholder="Raison (gardée dans le journal)" className={INPUT_CLASS} />
          </label>
          <Button type="submit" variant="danger" icon={XCircle} disabled={busy || reason.trim().length < 3} className="px-2 py-1 text-xs">
            Retirer la photo
          </Button>
        </form>
      )}
      {submission.status === "withdrawn" && (
        <Button icon={Undo2} onClick={() => void run(() => reinstateSubmission(submission.id))} disabled={busy} className="px-2 py-1 text-xs">
          Remettre en compétition
        </Button>
      )}
      {busy && (
        <p className="flex items-center gap-1 text-muted">
          <RotateCcw className="size-3.5 animate-spin" aria-hidden />
          Enregistrement…
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
