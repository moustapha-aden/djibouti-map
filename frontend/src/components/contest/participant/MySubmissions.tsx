"use client";

import { CloudUpload, ImageOff, PencilLine, RefreshCw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { CONTEST_SPACE_PATH } from "@/config/contest";
import { useAsync } from "@/hooks/useAsync";
import { useParticipant } from "@/hooks/useParticipant";
import { syncPendingSubmissions } from "@/lib/contest/submissionSync";
import { cn } from "@/lib/cn";
import { CONTEST_QUEUE_EVENT, listQueue, readPayload, removeEntry, retryEntry, type QueuedEntry, type QueuedPayload } from "@/lib/offline/contestQueue";
import { fetchSubmissionImage, listMySubmissions } from "@/services/contestService";
import type { Submission, SubmissionStatus } from "@/types/contest";

import { CorrectionDialog } from "./CorrectionDialog";
import { PageBanner, Pill } from "./PageBanner";

const STATUS_CLASSES: Record<SubmissionStatus, string> = {
  submitted: "bg-heritage-sky/20 text-heritage-sky-deep",
  validated: "bg-heritage-green/15 text-heritage-green-deep",
  correction_requested: "bg-amber-100 text-amber-900",
  refused: "bg-heritage-red/10 text-heritage-red",
  rejected: "bg-heritage-red/10 text-heritage-red",
  withdrawn: "bg-gray-200 text-gray-700",
};

function formatDate(value: string | null): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

/** Object URL of a private photo, revoked when the card goes away. */
function useImageUrl(source: string | Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!source) return;
    let objectUrl: string | null = null;
    const controller = new AbortController();
    const blob = typeof source === "string" ? fetchSubmissionImage(source, controller.signal) : Promise.resolve(source);
    blob.then(
      (value) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(value);
        setUrl(objectUrl);
      },
      () => undefined,
    );
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source]);
  return source ? url : null;
}

function Thumbnail({ source, alt, onOpen, muted = false }: { source: string | Blob | null; alt: string; onOpen?: () => void; muted?: boolean }) {
  const url = useImageUrl(source);
  const image = url ? (
    // eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie
    <img src={url} alt={alt} loading="lazy" className={cn("h-full w-full object-cover", muted && "grayscale")} />
  ) : (
    <ImageOff className="size-6 text-heritage-ink/30" aria-hidden />
  );
  return onOpen && url ? (
    <button type="button" onClick={onOpen} className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-heritage-sand" aria-label={`Agrandir : ${alt}`}>
      {image}
    </button>
  ) : (
    <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-heritage-sand">{image}</div>
  );
}

function Lightbox({ submission, onClose }: { submission: Submission; onClose: () => void }) {
  const url = useImageUrl(submission.photo_url);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={submission.title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={onClose}>
      <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white" aria-label="Fermer">
        <X className="size-5" aria-hidden />
      </button>
      <figure className="max-h-full max-w-5xl" onClick={(event) => event.stopPropagation()}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- private photo served with the session cookie
          <img src={url} alt={submission.title} className="max-h-[80dvh] w-auto rounded-lg object-contain" />
        ) : (
          <p className="text-white">Chargement…</p>
        )}
        <figcaption className="mt-2 text-sm text-white/85">
          {submission.title} · {submission.sector?.code}
        </figcaption>
      </figure>
    </div>
  );
}

function PendingCard({ entry, onChanged }: { entry: QueuedEntry; onChanged: () => void }) {
  const [payload, setPayload] = useState<QueuedPayload | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  useEffect(() => {
    readPayload(entry).then(setPayload, () => setUnreadable(true));
  }, [entry]);

  const discard = async () => {
    if (!window.confirm("Supprimer cette photo du téléphone ? Elle ne sera jamais envoyée.")) return;
    await removeEntry(entry.client_uuid);
    onChanged();
  };

  return (
    <li className="overflow-hidden rounded-xl border border-heritage-sand bg-white text-sm">
      <Thumbnail source={payload?.photo ?? null} alt={payload?.fields.title ?? "Photo en attente"} />
      <div className="space-y-1 p-3">
        <p className="font-semibold">{payload?.fields.title ?? (unreadable ? "Photo illisible sur cette page" : "…")}</p>
        <p className="text-heritage-ink/60">
          {payload?.sector_code && `Secteur ${payload.sector_code} · `}prise le {formatDate(payload?.position.captured_at ?? entry.created_at)}
        </p>
        {entry.status === "pending" ? (
          <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">En attente d&apos;envoi</span>
        ) : (
          <>
            <span className="inline-block rounded-full bg-heritage-red/10 px-2 py-0.5 text-xs font-semibold text-heritage-red">Envoi impossible</span>
            <p className="text-heritage-red">{entry.error}</p>
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => void retryEntry(entry).then(onChanged)} className="flex items-center gap-1 text-heritage-sky-deep underline">
                <RefreshCw className="size-3.5" aria-hidden />
                Réessayer
              </button>
              <button type="button" onClick={() => void discard()} className="flex items-center gap-1 text-heritage-red underline">
                <Trash2 className="size-3.5" aria-hidden />
                Supprimer
              </button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function SubmissionCard({ submission, onOpen, onCorrect }: { submission: Submission; onOpen: () => void; onCorrect: () => void }) {
  const muted = submission.status === "withdrawn" || submission.status === "refused";
  return (
    <li className="overflow-hidden rounded-xl border border-heritage-sand bg-white text-sm">
      <Thumbnail source={submission.thumbnail_url} alt={submission.title} onOpen={submission.photo_url ? onOpen : undefined} muted={muted} />
      <div className="space-y-1 p-3">
        <p className="font-semibold">{submission.title}</p>
        <p className="text-heritage-ink/60">
          {submission.category_label}
          {submission.sector && ` · Secteur ${submission.sector.code}`} · {formatDate(submission.captured_at)}
        </p>
        <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_CLASSES[submission.status])}>{submission.status_label}</span>
        {submission.refusal_reason && <p className="text-heritage-red">{submission.refusal_reason}</p>}
        {submission.withdrawn_reason && <p className="text-heritage-ink/70">{submission.withdrawn_reason}</p>}
        {submission.status === "correction_requested" && (
          <div className="space-y-1.5 pt-1">
            <p className="text-amber-900">Une correction est demandée par la modération.</p>
            <button type="button" onClick={onCorrect} className="flex items-center gap-1.5 rounded-md bg-heritage-sky-deep px-3 py-1.5 font-semibold text-white">
              <PencilLine className="size-4" aria-hidden />
              Corriger
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * « Mes envois »: photos still on the phone (decrypted for display only), then the photos
 * received by the server with their status and, for a refused one, the reason.
 */
export function MySubmissions() {
  const { profile, userId, offline } = useParticipant();
  const [version, setVersion] = useState(0);
  const [queue, setQueue] = useState<QueuedEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [opened, setOpened] = useState<Submission | null>(null);
  const [correcting, setCorrecting] = useState<Submission | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const loader = useCallback((signal: AbortSignal) => (offline ? Promise.resolve<Submission[]>([]) : listMySubmissions(signal)), [offline]);
  const { state } = useAsync(loader, version);

  useEffect(() => {
    if (userId === null) return;
    const load = () => void listQueue(userId).then(setQueue, () => setQueue([]));
    load();
    // A photo leaving the queue has just reached the server: reload the list too.
    const onChange = () => {
      load();
      setVersion((value) => value + 1);
    };
    window.addEventListener(CONTEST_QUEUE_EVENT, onChange);
    return () => window.removeEventListener(CONTEST_QUEUE_EVENT, onChange);
  }, [userId]);

  const participant = profile.status === "success" ? profile.data.participant : null;
  if (!participant) return null;

  const pending = queue.filter((entry) => entry.status === "pending").length;
  const sendNow = async () => {
    if (userId === null) return;
    setSyncing(true);
    await syncPendingSubmissions(userId).catch(() => undefined);
    setSyncing(false);
  };
  const submissions = state.status === "success" ? state.data : [];

  return (
    <>
      <PageBanner
        cityName={participant.city.name}
        title="Mes envois"
        text="Tes photos, leur statut et leur vérification. Une photo prise sans réseau attend ici et part toute seule dès le retour de la connexion."
        pills={
          <>
            {state.status === "success" && <Pill>{submissions.length} photo(s) reçue(s)</Pill>}
            {pending > 0 && <Pill>{pending} en attente</Pill>}
          </>
        }
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {notice && (
          <p role="status" className="rounded-lg border border-heritage-green/40 bg-heritage-green/10 p-3 text-sm text-heritage-green-deep">
            {notice}
          </p>
        )}
        {queue.length > 0 && (
          <section aria-labelledby="queue-title" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="queue-title" className="text-lg font-bold">
                Sur le téléphone
              </h2>
              {pending > 0 && !offline && (
                <button type="button" disabled={syncing} onClick={() => void sendNow()} className="flex items-center gap-1.5 rounded-md bg-heritage-green px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                  <CloudUpload className="size-4" aria-hidden />
                  {syncing ? "Envoi…" : "Envoyer maintenant"}
                </button>
              )}
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {queue.map((entry) => (
                <PendingCard key={entry.client_uuid} entry={entry} onChanged={() => setVersion((value) => value + 1)} />
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="received-title" className="space-y-3">
          <h2 id="received-title" className="text-lg font-bold">
            Photos reçues
          </h2>
          {offline && <p className="text-sm text-heritage-ink/60">Hors ligne : la liste des photos reçues s&apos;affichera au retour du réseau.</p>}
          {state.status === "loading" && <p className="text-sm text-heritage-ink/60">Chargement…</p>}
          {state.status === "error" && <p className="text-sm text-heritage-red">{state.error.message}</p>}
          {state.status === "success" && !offline && submissions.length === 0 && (
            <p className="rounded-lg border border-heritage-sand bg-white p-4 text-sm">
              Aucune photo pour l&apos;instant.{" "}
              <Link href={`${CONTEST_SPACE_PATH}/photo`} className="font-semibold text-heritage-sky-deep underline">
                Prendre une photo
              </Link>
            </p>
          )}
          {submissions.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {submissions.map((submission) => (
                <SubmissionCard key={submission.id} submission={submission} onOpen={() => setOpened(submission)} onCorrect={() => setCorrecting(submission)} />
              ))}
            </ul>
          )}
        </section>
      </div>

      {opened && <Lightbox submission={opened} onClose={() => setOpened(null)} />}
      {correcting && (
        <CorrectionDialog
          submission={correcting}
          onClose={() => setCorrecting(null)}
          onCorrected={(corrected) => {
            setCorrecting(null);
            setNotice(`Correction envoyée : « ${corrected.title} » repart en modération.`);
            setVersion((value) => value + 1);
          }}
        />
      )}
    </>
  );
}
