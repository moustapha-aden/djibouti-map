"use client";

import { Camera, CheckCircle2, Save, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { useParticipant } from "@/hooks/useParticipant";
import { HttpError, toError } from "@/lib/http";
import { correctSubmission } from "@/services/contestService";
import type { Submission, SubmissionFields } from "@/types/contest";

import { CameraPanel, type Shot } from "./capture/CameraPanel";
import { cleanFields, fieldsReady, SubmissionFieldsForm } from "./capture/SubmissionFieldsForm";
import { useContestTerritory } from "./capture/useContestTerritory";

function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

interface CorrectionDialogProps {
  submission: Submission;
  onClose: () => void;
  onCorrected: (submission: Submission) => void;
}

/**
 * Correction asked by the moderation (question Q6): the record is edited; a new shot is only
 * needed when the reason concerns the photo itself, and it must be taken in the commune again.
 * Online only: the server checks and keeps every revision.
 */
export function CorrectionDialog({ submission, onClose, onCorrected }: CorrectionDialogProps) {
  const { userId, offline } = useParticipant();
  const territory = useContestTerritory(userId, offline);
  const [fields, setFields] = useState<SubmissionFields>({
    neighborhood_id: submission.neighborhood?.id ?? null,
    category: submission.category,
    title: submission.title,
    local_name: submission.local_name,
    local_language: submission.local_language,
    story: submission.story,
    people_declaration: submission.people_declaration,
  });
  const [retaking, setRetaking] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shot) return;
    return () => URL.revokeObjectURL(shot.url);
  }, [shot]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!fieldsReady(fields, neighborhoods)) return;
    setBusy(true);
    setError(null);
    try {
      const corrected = await correctSubmission(submission.id, cleanFields(fields), shot ? { position: shot.position, photo: shot.blob } : null);
      onCorrected(corrected);
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  };

  // The new shot must be taken in the commune of the photo (the reservation cannot change after a photo).
  const communeMatches = territory.status === "ready" && territory.data.commune?.id === submission.commune?.id;
  const neighborhoods = communeMatches && territory.status === "ready" ? (territory.data.commune?.neighborhoods ?? []) : [];

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="correction-title" className="fixed inset-0 z-50 overflow-y-auto bg-heritage-paper">
      <div className="mx-auto max-w-6xl px-4 py-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="correction-title" className="text-xl font-bold">
              Corriger « {submission.title} »
            </h2>
            <p className="text-sm text-heritage-ink/70">
              La modération demande une correction. Corrige le texte ; reprends la photo seulement si la demande porte sur l&apos;image.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-full p-2 hover:bg-heritage-sand/60" aria-label="Fermer">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {submission.moderation && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
            <p className="font-semibold">Motif : {submission.moderation.reason}</p>
            {submission.moderation.message && <p className="mt-1">Message de la modération : « {submission.moderation.message} »</p>}
            <p className="mt-1 text-heritage-ink/70">
              {submission.moderation.needs_new_photo ? "Ce motif porte sur l'image : une nouvelle prise de vue est attendue." : "Ce motif porte sur le texte : la photo peut être gardée."}
            </p>
          </div>
        )}

        {offline && (
          <p role="alert" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
            La correction se fait avec du réseau : reviens ici une fois connecté.
          </p>
        )}

        {retaking && !shot ? (
          <div className="space-y-3">
            {territory.status === "loading" && <p className="text-sm text-heritage-ink/60">Chargement de ta commune…</p>}
            {territory.status === "error" && <p className="text-sm text-heritage-red">{territory.message}</p>}
            {territory.status === "ready" && !communeMatches && <p className="text-sm text-heritage-red">La commune de cette photo n&apos;est plus celle de ta réservation : la nouvelle prise de vue est impossible.</p>}
            {territory.status === "ready" && communeMatches && <CameraPanel territory={territory.data} queued={null} onShot={setShot} autoStart />}
            <button type="button" onClick={() => setRetaking(false)} className="text-sm text-heritage-sky-deep underline">
              Garder la photo actuelle
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              {shot ? (
                <>
                  <div className="relative overflow-hidden rounded-xl bg-heritage-ink">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local object URL of the new shot */}
                    <img src={shot.url} alt={`Nouvelle photo de « ${submission.title} »`} className="w-full object-contain" />
                    <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-heritage-green px-3 py-1 text-xs font-semibold text-white">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Nouvelle photo
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShot(null);
                      setRetaking(false);
                    }}
                    className="text-sm text-heritage-sky-deep underline"
                  >
                    Annuler la nouvelle photo
                  </button>
                </>
              ) : (
                <div className="rounded-xl border border-heritage-sand bg-white p-4 text-sm">
                  <p>
                    Photo actuelle : version {submission.revision}
                    {submission.commune && `, commune ${submission.commune.name}`}
                    {submission.neighborhood && `, quartier ${submission.neighborhood.name}`}.
                  </p>
                  <button
                    type="button"
                    disabled={offline}
                    onClick={() => setRetaking(true)}
                    className="mt-3 flex items-center gap-1.5 rounded-md border border-heritage-sky-deep px-3 py-1.5 font-semibold text-heritage-sky-deep disabled:opacity-50"
                  >
                    <Camera className="size-4" aria-hidden />
                    Reprendre la photo sur place
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <SubmissionFieldsForm value={fields} onChange={setFields} neighborhoods={neighborhoods} idPrefix="correction" />
              {error && (
                <p role="alert" className="text-sm text-heritage-red">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy || offline || !fieldsReady(fields, neighborhoods)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-heritage-green px-4 py-2.5 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60"
              >
                <Save className="size-4" aria-hidden />
                {busy ? "Envoi…" : "Envoyer la correction"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
