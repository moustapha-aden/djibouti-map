"use client";

import { CheckCircle2, MapPinned } from "lucide-react";
import { useCallback, useState } from "react";

import { useAsync } from "@/hooks/useAsync";
import { useParticipant } from "@/hooks/useParticipant";
import { HttpError, toError } from "@/lib/http";
import { cn } from "@/lib/cn";
import { cancelReservation, listReservableCommunes, reserveCommune } from "@/services/contestService";

import { CommuneMapExplorer } from "./CommuneMapExplorer";
import { PageBanner, Pill } from "./PageBanner";


function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

/** « Ma commune »: open communes of the participant's city, places left, reservation. */
export function CommuneReservation() {
  const { profile, setProfile, reload } = useParticipant();
  const [version, setVersion] = useState(0);
  const loader = useCallback((signal: AbortSignal) => listReservableCommunes(signal), []);
  const { state: communes } = useAsync(loader, version);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  /** Neighbourhood picked in each commune's list, before saving ("" = none). */
  const [quarters, setQuarters] = useState<Record<number, number | "">>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const data = profile.status === "success" ? profile.data : null;
  const participant = data?.participant;
  if (!data || !participant) return null;

  const reservedId = data.reservation?.commune.id ?? null;
  const features = communes.status === "success" ? communes.data.features.filter((feature) => feature.properties.commune_id !== null) : [];
  const placesLeft = features.reduce((total, feature) => total + (feature.properties.remaining ?? 0), 0);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
      setVersion((value) => value + 1);
    }
  };

  const reservedQuarter = data.reservation?.neighborhood?.id ?? "";
  const quarterOf = (communeId: number): number | "" => quarters[communeId] ?? (communeId === reservedId ? reservedQuarter : "");

  const reserve = (communeId: number) =>
    void run(async () => {
      const quarter = quarterOf(communeId);
      setProfile(await reserveCommune(communeId, quarter === "" ? null : quarter));
    });

  const cancel = () => {
    if (!window.confirm("Annuler la réservation ? La place sera libérée pour d'autres participants.")) return;
    void run(async () => {
      await cancelReservation();
      reload();
    });
  };

  return (
    <>
      <PageBanner
        cityName={participant.city.name}
        title="Ma commune"
        text={`Choisis la commune de ${participant.city.name} où tu photographieras le patrimoine${data.team ? ` avec l'équipe « ${data.team.name} »` : ""}, puis ton quartier. Une équipe ou un participant seul occupe une place.`}
        pills={
          communes.status === "success" && (
            <>
              <Pill>{features.length} commune(s) ouverte(s)</Pill>
              <Pill>{placesLeft} place(s) restante(s)</Pill>
            </>
          )
        }
      />

      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-6 lg:grid-cols-[1fr_22rem]">
        <div className="h-[65vh] min-h-96 lg:h-[calc(100dvh-14rem)]">
          {communes.status === "success" && <CommuneMapExplorer communes={communes.data} selectedId={selectedId} reservedId={reservedId} onSelect={setSelectedId} />}
        </div>

        <aside className="space-y-3" aria-label="Communes">
          {!participant.can_participate && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
              L&apos;autorisation parentale est en attente : tu pourras réserver dès qu&apos;elle sera accordée (voir l&apos;accueil).
            </p>
          )}
          {data.reservation && (
            <div className="rounded-lg border border-heritage-sky-deep/40 bg-heritage-sky/10 p-3 text-sm">
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="size-4 text-heritage-sky-deep" aria-hidden />
                Réservé : {data.reservation.commune.name}
                {data.reservation.neighborhood && ` · ${data.reservation.neighborhood.name}`}
              </p>
              <button type="button" disabled={busy} onClick={cancel} className="mt-1 text-heritage-red underline">
                Annuler la réservation
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-heritage-red">
              {error}
            </p>
          )}
          {communes.status === "loading" && <p className="text-sm text-heritage-ink/60">Chargement des communes…</p>}
          {communes.status === "error" && <p className="text-sm text-heritage-red">{communes.error.message}</p>}
          {communes.status === "success" && features.length === 0 && (
            <p className="text-sm text-heritage-ink/60">Aucune commune n&apos;est encore ouverte dans ta ville. Reviens bientôt !</p>
          )}
          <ul className="max-h-[calc(100dvh-20rem)] space-y-2 overflow-y-auto">
            {features.map(({ properties: commune }) => {
              const id = commune.commune_id as number;
              const reserved = id === reservedId;
              const remaining = commune.remaining ?? 0;
              const full = remaining <= 0 && !reserved;
              return (
                <li key={id}>
                  <div
                    className={cn(
                      "rounded-lg border bg-white p-3 text-sm",
                      selectedId === id ? "border-heritage-sky-deep ring-2 ring-heritage-sky-deep/30" : "border-heritage-sand",
                    )}
                  >
                    <button type="button" onClick={() => setSelectedId(id)} className="flex w-full items-start gap-2 text-left">
                      <MapPinned className={cn("mt-0.5 size-4 shrink-0", full ? "text-gray-400" : "text-heritage-green")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{commune.name}</span>
                        <span className="text-heritage-ink/60">
                          {full ? "complète" : `${remaining} place(s) sur ${commune.capacity ?? 0}`}
                          {commune.neighborhoods_count > 0 && ` · ${commune.neighborhoods_count} quartier(s)`}
                        </span>
                      </span>
                    </button>
                    {participant.can_participate && !full && (commune.neighborhoods?.length ?? 0) > 0 && (selectedId === id || reserved) && (
                      <label className="mt-2 block">
                        <span className="text-xs font-semibold text-heritage-ink/70">Quartier (facultatif)</span>
                        <select
                          value={quarterOf(id)}
                          disabled={busy}
                          onChange={(event) => setQuarters((current) => ({ ...current, [id]: event.target.value ? Number(event.target.value) : "" }))}
                          className="mt-1 w-full rounded-md border border-heritage-sand bg-white px-2 py-1.5"
                        >
                          <option value="">Choisir plus tard</option>
                          {commune.neighborhoods?.map((neighborhood) => (
                            <option key={neighborhood.id} value={neighborhood.id}>
                              {neighborhood.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {participant.can_participate && reserved && quarterOf(id) !== reservedQuarter && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => reserve(id)}
                        className="mt-2 w-full rounded-md bg-heritage-sky-deep px-3 py-1.5 font-semibold text-white disabled:opacity-60"
                      >
                        Enregistrer le quartier
                      </button>
                    )}
                    {participant.can_participate && !reserved && !full && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => reserve(id)}
                        className="mt-2 w-full rounded-md bg-heritage-green px-3 py-1.5 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60"
                      >
                        {data.reservation ? "Choisir cette commune à la place" : "Réserver cette commune"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </>
  );
}
