"use client";

import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Copy, ImageOff, MapPin, PencilLine, ShieldAlert, X, XCircle } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { ContestCityPicker } from "@/components/contest/staff/ContestCityPicker";
import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useModerationMapLayers } from "@/hooks/useModerationMapLayers";
import { usePrivateImage } from "@/hooks/usePrivateImage";
import { cn } from "@/lib/cn";
import { HttpError, toError } from "@/lib/http";
import { decideModeration, getModerationItem, listContestCities, listModerationQueue, listModerationReasons } from "@/services/contestService";
import type { ModerationDecisionValue, ModerationItem, ModerationReasons, SubmissionStatus } from "@/types/contest";

const FILTERS: { status: "" | SubmissionStatus; label: string }[] = [
  { status: "submitted", label: "À modérer" },
  { status: "correction_requested", label: "À corriger" },
  { status: "validated", label: "Validées" },
  { status: "rejected", label: "Rejetées" },
  { status: "withdrawn", label: "Retirées" },
  { status: "", label: "Toutes" },
];

const TONES: Record<SubmissionStatus, StatusTone> = {
  submitted: "warning",
  validated: "success",
  correction_requested: "neutral",
  rejected: "danger",
  withdrawn: "neutral",
  refused: "danger",
};

function formatDate(value: string | null | undefined): string {
  return value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : "—";
}

function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

function Thumb({ url, alt }: { url: string | null; alt: string }) {
  const src = usePrivateImage(url);
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-hover">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <ImageOff className="size-4 text-muted" aria-hidden />
      )}
    </span>
  );
}

function CheckLine({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  const Icon = ok === null ? AlertTriangle : ok ? CheckCircle2 : XCircle;
  return (
    <li className={cn("flex items-start gap-1.5", ok === false ? "text-danger" : ok === null ? "text-warning" : "text-success")}>
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span className="text-foreground">{children}</span>
    </li>
  );
}

/** One photo: image, record, checks, history and the decision. */
function ModerationDetail({ id, reasons, onBack, onDecided }: { id: number; reasons: ModerationReasons | null; onBack: () => void; onDecided: () => void }) {
  const loader = useCallback((signal: AbortSignal) => getModerationItem(id, signal), [id]);
  const { state } = useAsync(loader, 0);
  const item = state.status === "success" ? state.data : null;
  useModerationMapLayers(item);
  const photo = usePrivateImage(item?.photo_url ?? null);
  const [enlarged, setEnlarged] = useState(false);
  const [mode, setMode] = useState<ModerationDecisionValue | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement de la photo…</p>;
  if (state.status === "error") return <p className="text-xs text-danger">{state.error.message}</p>;
  if (!item) return null;

  const options = mode === "correction_requested" ? (reasons?.correction_requested ?? []) : mode === "rejected" ? (reasons?.rejected ?? []) : [];
  const chosen = options.find((option) => option.code === reason);
  const checks = item.checks;

  const decide = async (decision: ModerationDecisionValue) => {
    setBusy(true);
    setError(null);
    try {
      await decideModeration(item.id, { revision: item.revision, decision, reason_code: decision === "validated" ? null : reason || null, message: message.trim() || null });
      onDecided();
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };

  const choose = (value: ModerationDecisionValue | null) => {
    setMode(value);
    setReason("");
    setMessage("");
    setError(null);
  };

  return (
    <div className="space-y-3 text-xs">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-accent hover:underline">
        <ArrowLeft className="size-3.5" aria-hidden />
        Retour à la file
      </button>

      <div className="overflow-hidden rounded-lg bg-black">
        {photo ? (
          <button type="button" onClick={() => setEnlarged(true)} className="block w-full" aria-label="Agrandir la photo">
            {/* eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie */}
            <img src={photo} alt={item.title} className="max-h-[22rem] w-full object-contain" />
          </button>
        ) : (
          <p className="p-6 text-center text-muted">Chargement de l&apos;image…</p>
        )}
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{item.title}</h3>
          <p className="text-muted">
            {item.category_label} · {item.commune ? item.commune.name : "sans commune"}
            {item.neighborhood && ` · ${item.neighborhood.name}`} · version {item.revision}
          </p>
          <p className="text-muted">
            Auteur : <span className="font-mono">{item.author.pseudonym}</span>
            {item.author.minor && " · mineur"} · prise le {formatDate(item.captured_at)}, reçue le {formatDate(item.received_at)}
          </p>
        </div>
        <StatusBadge tone={TONES[item.status]}>{item.status_label}</StatusBadge>
      </div>

      {item.local_name && (
        <p>
          <span className="text-muted">Nom local :</span> {item.local_name}
          {item.local_language_label && ` (${item.local_language_label})`}
        </p>
      )}
      <p className="whitespace-pre-line rounded-md border border-border bg-surface-hover p-2 leading-relaxed">{item.story}</p>
      <p>
        <span className="text-muted">Personnes :</span> {item.people_declaration_label}
      </p>

      {checks && (
        <section aria-label="Contrôles" className="rounded-md border border-border p-2">
          <h4 className="mb-1 font-semibold">Contrôles</h4>
          <ul className="space-y-1">
            <CheckLine ok={checks.gps_tolerance_respected}>
              Distance à la commune : {checks.distance_to_commune_m === null ? "inconnue" : checks.distance_to_commune_m === 0 ? "dans la commune" : `${Math.round(checks.distance_to_commune_m)} m`}
            </CheckLine>
            <CheckLine ok={checks.accuracy_good}>Précision GPS : {checks.accuracy_m === null ? "non fournie" : `${Math.round(checks.accuracy_m)} m`}</CheckLine>
            <CheckLine ok={!checks.in_excluded_zone}>{checks.in_excluded_zone ? "Prise dans une zone exclue" : "Hors des zones exclues"}</CheckLine>
            <CheckLine ok={checks.duplicates.length === 0}>
              {checks.duplicates.length === 0 ? "Aucun doublon possible" : `${checks.duplicates.length} doublon(s) possible(s) (moins de 30 m et 15 min)`}
            </CheckLine>
          </ul>
          {checks.duplicates.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 pl-5 text-muted">
              {checks.duplicates.map((duplicate) => (
                <li key={duplicate.id} className="flex items-center gap-1">
                  <Copy className="size-3" aria-hidden />#{duplicate.id} « {duplicate.title} » · {duplicate.pseudonym} · {duplicate.distance_m} m, {duplicate.minutes_apart} min
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 flex items-center gap-1 text-muted">
            <MapPin className="size-3" aria-hidden />
            Sur la carte : la commune en vert, le point de prise de vue en rouge.
          </p>
        </section>
      )}

      {item.history && item.history.length > 0 && (
        <section aria-label="Historique" className="space-y-1">
          <h4 className="font-semibold">Décisions précédentes</h4>
          {item.history.map((entry) => (
            <p key={`${entry.revision}-${entry.created_at}`} className="text-muted">
              Version {entry.revision} : {entry.decision_label}
              {entry.reason && ` (${entry.reason})`} le {formatDate(entry.created_at)}
              {entry.message && ` · « ${entry.message} »`}
            </p>
          ))}
        </section>
      )}

      {item.status === "submitted" && (
        <section aria-label="Décision" className="space-y-2 border-t border-border pt-3">
          {mode === null ? (
            <div className="grid grid-cols-3 gap-2">
              <Button icon={Check} variant="primary" disabled={busy} onClick={() => void decide("validated")} className="justify-center px-2 py-1.5 text-xs">
                Valider
              </Button>
              <Button icon={PencilLine} disabled={busy} onClick={() => choose("correction_requested")} className="justify-center px-2 py-1.5 text-xs">
                Correction
              </Button>
              <Button icon={ShieldAlert} disabled={busy} onClick={() => choose("rejected")} className="justify-center px-2 py-1.5 text-xs text-danger">
                Rejeter
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-semibold">{mode === "correction_requested" ? "Demander une correction" : "Rejeter la photo"}</p>
              <select value={reason} onChange={(event) => setReason(event.target.value)} className={INPUT_CLASS} aria-label="Motif">
                <option value="">Choisir un motif…</option>
                {options.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
              {chosen?.needs_new_photo && <p className="text-muted">Ce motif demandera au participant de reprendre la photo sur place.</p>}
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={3}
                maxLength={1000}
                placeholder={chosen?.needs_message ? "Message obligatoire : expliquez le motif" : "Message au participant (facultatif)"}
                className={INPUT_CLASS}
                aria-label="Message au participant"
              />
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  disabled={busy || !reason || (chosen?.needs_message === true && !message.trim())}
                  onClick={() => void decide(mode)}
                  className="px-3 py-1.5 text-xs"
                >
                  {busy ? "Envoi…" : "Confirmer"}
                </Button>
                <Button disabled={busy} onClick={() => choose(null)} className="px-3 py-1.5 text-xs">
                  Annuler
                </Button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <p className="text-muted">Chaque décision est définitive et inscrite au journal.</p>
        </section>
      )}

      {enlarged && photo && (
        <div role="dialog" aria-modal="true" aria-label={item.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setEnlarged(false)}>
          <button type="button" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white" aria-label="Fermer" onClick={() => setEnlarged(false)}>
            <X className="size-5" aria-hidden />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie */}
          <img src={photo} alt={item.title} className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </div>
  );
}

/**
 * « Concours : modération » (moderators and administrators): queue filtered by status, city and
 * commune, then one photo at a time with its checks. The author is only known by a pseudonym.
 * After a decision the next photo waiting opens by itself.
 */
export function ContestModerationPanel() {
  const [status, setStatus] = useState<"" | SubmissionStatus>("submitted");
  const [cityId, setCityId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasons, setReasons] = useState<ModerationReasons | null>(null);

  const citiesLoader = useCallback((signal: AbortSignal) => listContestCities(signal), []);
  const { state: cities } = useAsync(citiesLoader, 0);
  const queueLoader = useCallback((signal: AbortSignal) => listModerationQueue({ status, city_id: cityId, page }, signal), [status, cityId, page]);
  const { state: queue } = useAsync(queueLoader, version);

  useEffect(() => {
    const controller = new AbortController();
    listModerationReasons(controller.signal).then(setReasons, () => undefined);
    return () => controller.abort();
  }, []);

  const onDecided = async () => {
    const current = openId;
    setVersion((value) => value + 1);
    // Next photo waiting (same filters), or back to the queue when it is empty.
    try {
      const next = await listModerationQueue({ status: "submitted", city_id: cityId, page: 1 });
      const following = next.data.find((item) => item.id !== current);
      setNotice(following ? "Décision enregistrée. Photo suivante :" : "Décision enregistrée. Plus aucune photo à modérer.");
      setOpenId(following?.id ?? null);
    } catch {
      setOpenId(null);
    }
  };

  if (openId !== null) {
    return (
      <div className="space-y-2">
        {notice && <p className="rounded-md bg-success/15 px-2 py-1 text-xs text-success">{notice}</p>}
        <ModerationDetail
          key={openId}
          id={openId}
          reasons={reasons}
          onBack={() => {
            setOpenId(null);
            setNotice(null);
          }}
          onDecided={() => void onDecided()}
        />
      </div>
    );
  }

  const counts = queue.status === "success" ? queue.data.meta.counts : {};
  const items: ModerationItem[] = queue.status === "success" ? queue.data.data : [];

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">Les auteurs ne sont connus que par leur pseudonyme. Photos les plus anciennes en premier.</p>
      {notice && <p className="rounded-md bg-success/15 px-2 py-1 text-xs text-success">{notice}</p>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par statut">
        {FILTERS.map((filter) => {
          const count = filter.status ? counts[filter.status] : undefined;
          return (
            <button
              key={filter.status || "all"}
              type="button"
              aria-pressed={status === filter.status}
              onClick={() => {
                setStatus(filter.status);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs",
                status === filter.status ? "border-accent bg-accent text-white" : "border-border text-muted hover:text-foreground",
              )}
            >
              {filter.label}
              {count !== undefined && ` (${count})`}
            </button>
          );
        })}
      </div>
      <ContestCityPicker
        cities={cities}
        value={cityId}
        onChange={(id) => {
          setCityId(id);
          setPage(1);
        }}
      />

      {queue.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {queue.status === "error" && <p className="text-xs text-danger">{queue.error.message}</p>}
      {queue.status === "success" && items.length === 0 && <p className="text-xs text-muted">Aucune photo pour ce filtre.</p>}
      {items.length > 0 && (
        <ul className="divide-y divide-border" aria-label="Photos">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => setOpenId(item.id)} className="flex w-full items-center gap-2.5 py-2 text-left hover:bg-surface-hover">
                <Thumb url={item.thumbnail_url} alt={item.title} />
                <span className="min-w-0 flex-1 text-xs">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block text-muted">
                    {item.commune?.name ?? "—"}
                    {item.neighborhood && ` · ${item.neighborhood.name}`} · <span className="font-mono">{item.author.pseudonym}</span>
                    {item.author.minor && " · mineur"}
                  </span>
                  <span className="block text-muted">Reçue le {formatDate(item.received_at)}</span>
                </span>
                <StatusBadge tone={TONES[item.status]}>{item.status_label}</StatusBadge>
              </button>
            </li>
          ))}
        </ul>
      )}
      {queue.status === "success" && queue.data.meta.last_page > 1 && (
        <div className="flex items-center justify-between text-xs">
          <Button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="px-2 py-1 text-xs">
            Précédentes
          </Button>
          <span className="text-muted">
            Page {page} / {queue.data.meta.last_page}
          </span>
          <Button disabled={page >= queue.data.meta.last_page} onClick={() => setPage((value) => value + 1)} className="px-2 py-1 text-xs">
            Suivantes
          </Button>
        </div>
      )}
    </div>
  );
}
