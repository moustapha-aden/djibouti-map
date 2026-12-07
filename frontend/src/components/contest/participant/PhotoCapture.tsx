"use client";

import { CheckCircle2, RotateCcw, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { CONTEST_SPACE_PATH } from "@/config/contest";
import { useParticipant } from "@/hooks/useParticipant";
import { toError } from "@/lib/http";
import { CONTEST_QUEUE_EVENT, enqueue, listQueue } from "@/lib/offline/contestQueue";
import { newClientUuid } from "@/lib/offline/surveyStore";
import type { SubmissionFields } from "@/types/contest";

import { CameraPanel, type Shot } from "./capture/CameraPanel";
import { cleanFields, EMPTY_FIELDS, fieldsReady, SubmissionFieldsForm } from "./capture/SubmissionFieldsForm";
import { useContestTerritory } from "./capture/useContestTerritory";
import { PageBanner, Pill } from "./PageBanner";

/**
 * « Prendre une photo »: camera and GPS check (CameraPanel), then the record. The photo goes
 * to the encrypted queue and leaves at once, or as soon as the network returns.
 */
export function PhotoCapture() {
  const router = useRouter();
  const { profile, userId, offline } = useParticipant();
  const territory = useContestTerritory(userId, offline);
  const [queued, setQueued] = useState(0);
  const [shot, setShot] = useState<Shot | null>(null);
  const [retakes, setRetakes] = useState(0);
  const [fields, setFields] = useState<SubmissionFields>(EMPTY_FIELDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Photos still on the phone (drafts and photos being sent) count in the cap.
  useEffect(() => {
    if (userId === null) return;
    const count = () => void listQueue(userId).then((entries) => setQueued(entries.filter((entry) => entry.status !== "failed").length), () => undefined);
    count();
    window.addEventListener(CONTEST_QUEUE_EVENT, count);
    return () => window.removeEventListener(CONTEST_QUEUE_EVENT, count);
  }, [userId]);

  useEffect(() => {
    if (!shot) return;
    return () => URL.revokeObjectURL(shot.url);
  }, [shot]);

  const participant = profile.status === "success" ? profile.data.participant : null;
  if (!participant) return null;

  const commune = territory.status === "ready" ? territory.data.commune : null;
  const neighborhoods = commune?.neighborhoods ?? [];
  // Starts from the neighbourhood chosen with the reservation; the participant can change it per photo.
  const form: SubmissionFields = fields.neighborhood_id === null && commune?.neighborhood_id ? { ...fields, neighborhood_id: commune.neighborhood_id } : fields;
  const remaining = territory.status === "ready" ? Math.max(0, territory.data.max_photos - territory.data.photos_counted - queued) : null;

  const retake = () => {
    setShot(null);
    setRetakes((value) => value + 1);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!shot || userId === null || !fieldsReady(form, neighborhoods)) return;
    setBusy(true);
    setError(null);
    try {
      await enqueue(newClientUuid(), userId, { fields: cleanFields(form), position: shot.position, commune_name: commune?.name ?? null, photo: shot.blob });
      router.push(`${CONTEST_SPACE_PATH}/envois`);
    } catch (failure) {
      setError(toError(failure).message);
      setBusy(false);
    }
  };

  return (
    <>
      <PageBanner
        cityName={participant.city.name}
        title="Prendre une photo"
        text={`Photographie sur place, dans ta commune, puis raconte l'histoire du lieu. La photo est gardée dans « Mes envois » : tu l'envoies ensuite à la modération${territory.status === "ready" ? ` (${territory.data.max_photos} photos au maximum)` : ""}.`}
        pills={
          <>
            {commune && <Pill>{commune.name}</Pill>}
            {remaining !== null && <Pill>{remaining} photo(s) restante(s)</Pill>}
            {queued > 0 && <Pill>{queued} à envoyer</Pill>}
          </>
        }
      />

      <div className="mx-auto max-w-6xl px-4 py-6">
        {!participant.can_participate && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">L&apos;autorisation parentale est en attente : tu pourras photographier dès qu&apos;elle sera accordée.</p>
        )}
        {participant.can_participate && territory.status === "loading" && <p className="text-sm text-heritage-ink/60">Chargement de ta commune…</p>}
        {participant.can_participate && territory.status === "error" && (
          <p role="alert" className="text-sm text-heritage-red">
            {territory.message}
          </p>
        )}
        {participant.can_participate && territory.status === "ready" && !commune && (
          <p className="rounded-lg border border-heritage-sand bg-white p-4 text-sm">
            Réserve d&apos;abord une commune :{" "}
            <Link href={`${CONTEST_SPACE_PATH}/commune`} className="font-semibold text-heritage-sky-deep underline">
              Ma commune
            </Link>
            .
          </p>
        )}

        {participant.can_participate && territory.status === "ready" && commune && !shot && (
          <CameraPanel key={retakes} territory={territory.data} queued={queued} onShot={setShot} autoStart={retakes > 0} />
        )}

        {shot && commune && (
          <form onSubmit={(event) => void submit(event)} className="grid gap-6 lg:grid-cols-2">
            <figure className="space-y-2">
              <div className="relative overflow-hidden rounded-xl bg-heritage-ink">
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL of the shot */}
                <img src={shot.url} alt={`Photo prise dans la commune ${commune.name}`} className="w-full object-contain" />
                <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-heritage-green px-3 py-1 text-xs font-semibold text-white">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Photo prise
                </span>
              </div>
              <figcaption className="text-sm text-heritage-ink/70">
                Commune {commune.name}
                {shot.position.accuracy_m !== null && ` · précision ${Math.round(shot.position.accuracy_m)} m`}
              </figcaption>
              <button type="button" onClick={retake} className="flex items-center gap-1.5 text-sm text-heritage-sky-deep underline">
                <RotateCcw className="size-4" aria-hidden />
                Reprendre la photo
              </button>
            </figure>

            <div className="space-y-4">
              <SubmissionFieldsForm value={form} onChange={setFields} neighborhoods={neighborhoods} />
              {error && (
                <p role="alert" className="text-sm text-heritage-red">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy || !fieldsReady(form, neighborhoods)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-heritage-green px-4 py-2.5 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60"
              >
                <Send className="size-4" aria-hidden />
                {busy ? "Enregistrement…" : "Garder la photo"}
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
