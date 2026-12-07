"use client";

import { CloudUpload, ImageOff, PencilLine, RefreshCw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { CONTEST_SPACE_PATH } from "@/config/contest";
import { useAsync } from "@/hooks/useAsync";
import { useContest } from "@/hooks/useContest";
import { usePrivateImage } from "@/hooks/usePrivateImage";
import { useParticipant } from "@/hooks/useParticipant";
import { syncPendingSubmissions } from "@/lib/contest/submissionSync";
import { cn } from "@/lib/cn";
import { CONTEST_QUEUE_EVENT, listQueue, readPayload, removeEntry, retryEntry, sendEntry, type QueuedEntry, type QueuedPayload } from "@/lib/offline/contestQueue";
import { listMySubmissions } from "@/services/contestService";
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

function Thumbnail({ source, alt, onOpen, muted = false }: { source: string | Blob | null; alt: string; onOpen?: () => void; muted?: boolean }) {
  const url = usePrivateImage(source);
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
  const url = usePrivateImage(submission.photo_url);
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
          {submission.title}
          {submission.commune && ` · ${submission.commune.name}`}
          {submission.neighborhood && ` · ${submission.neighborhood.name}`}
        </figcaption>
      </figure>
    </div>
  );
}

function PendingCard({ entry, onChanged, onSend }: { entry: QueuedEntry; onChanged: () => void; onSend: (entry: QueuedEntry) => void }) {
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
          {payload?.commune_name && `${payload.commune_name} · `}prise le {formatDate(payload?.position.captured_at ?? entry.created_at)}
        </p>
        {entry.status === "draft" ? (
          <>
            <span className="inline-block rounded-full bg-heritage-sky/20 px-2 py-0.5 text-xs font-semibold text-heritage-sky-deep">Pas encore envoyée</span>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={unreadable}
                onClick={() => onSend(entry)}
                className="flex items-center gap-1 rounded-md bg-heritage-green px-2.5 py-1 font-semibold text-white disabled:opacity-60"
              >
                <CloudUpload className="size-3.5" aria-hidden />
                Envoyer à la modération
              </button>
              <button type="button" onClick={() => void discard()} className="flex items-center gap-1 text-heritage-red underline">
                <Trash2 className="size-3.5" aria-hidden />
                Supprimer
              </button>
            </div>
          </>
        ) : entry.status === "pending" ? (
          <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">En cours d&apos;envoi</span>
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
          {submission.commune && ` · ${submission.commune.name}`}
          {submission.neighborhood && ` · ${submission.neighborhood.name}`} · {formatDate(submission.captured_at)}
        </p>
        <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_CLASSES[submission.status])}>{submission.status_label}</span>
        {submission.refusal_reason && <p className="text-heritage-red">{submission.refusal_reason}</p>}
        {submission.withdrawn_reason && <p className="text-heritage-ink/70">{submission.withdrawn_reason}</p>}
        {submission.moderation && (
          <div className="rounded-md bg-heritage-sand/40 p-2 text-heritage-ink/80">
            <p className="font-semibold">{submission.moderation.reason}</p>
            {submission.moderation.message && <p className="mt-0.5">« {submission.moderation.message} »</p>}
          </div>
        )}
        {submission.status === "correction_requested" && (
          <div className="space-y-1.5 pt-1">
            <p className="text-amber-900">
              {submission.moderation?.needs_new_photo ? "Reprends la photo sur place et vérifie le texte." : "Corrige le texte : la photo est gardée."}
            </p>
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
  const { config } = useContest();
  const maxPhotos = config.status === "success" ? config.data.max_photos_per_participant : null;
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
  const drafts = queue.filter((entry) => entry.status === "draft");
  const sendNow = async () => {
    if (userId === null) return;
    setSyncing(true);
    const result = await syncPendingSubmissions(userId).catch(() => null);
    setSyncing(false);
    if (result && result.sent > 0) setNotice(`${result.sent} photo(s) envoyée(s) à la modération.`);
  };
  /** Sends drafts to moderation: right away when online, otherwise as soon as the network returns. */
  const send = async (entries: QueuedEntry[]) => {
    const what = entries.length > 1 ? `ces ${entries.length} photos` : "cette photo";
    if (!window.confirm(`Envoyer ${what} à la modération ? Une photo envoyée compte dans ton maximum et ne peut plus être retirée d'ici.`)) return;
    for (const entry of entries) await sendEntry(entry);
    if (offline) {
      setNotice("Pas de réseau : l'envoi partira tout seul dès le retour de la connexion.");
      return;
    }
    await sendNow();
  };
  const submissions = state.status === "success" ? state.data : [];

  return (
    <>
      <PageBanner
        cityName={participant.city.name}
        title="Mes envois"
        text={`Tes photos gardées sur le téléphone, puis envoyées à la modération${maxPhotos ? ` (${maxPhotos} au maximum)` : ""}. Une photo envoyée sans réseau part toute seule dès le retour de la connexion.`}
        pills={
          <>
            {state.status === "success" && <Pill>{submissions.length} photo(s) reçue(s)</Pill>}
            {drafts.length > 0 && <Pill>{drafts.length} à envoyer</Pill>}
            {pending > 0 && <Pill>{pending} en cours d&apos;envoi</Pill>}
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
              {drafts.length > 1 && (
                <button type="button" disabled={syncing} onClick={() => void send(drafts)} className="flex items-center gap-1.5 rounded-md bg-heritage-green px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                  <CloudUpload className="size-4" aria-hidden />
                  Tout envoyer à la modération ({drafts.length})
                </button>
              )}
              {pending > 0 && !offline && (
                <button type="button" disabled={syncing} onClick={() => void sendNow()} className="flex items-center gap-1.5 rounded-md bg-heritage-green px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                  <CloudUpload className="size-4" aria-hidden />
                  {syncing ? "Envoi…" : "Envoyer maintenant"}
                </button>
              )}
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {queue.map((entry) => (
                <PendingCard key={entry.client_uuid} entry={entry} onChanged={() => setVersion((value) => value + 1)} onSend={(chosen) => void send([chosen])} />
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
