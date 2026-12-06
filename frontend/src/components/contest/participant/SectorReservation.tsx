"use client";

import { CheckCircle2, MapPinned } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useState } from "react";

import { useAsync } from "@/hooks/useAsync";
import { useParticipant } from "@/hooks/useParticipant";
import { HttpError, toError } from "@/lib/http";
import { cn } from "@/lib/cn";
import { cancelReservation, listReservableSectors, reserveSector } from "@/services/contestService";

import { PageBanner, Pill } from "./PageBanner";

const ContestSectorMap = dynamic(() => import("./ContestSectorMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-xl bg-heritage-sand" />,
});

function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

/** « Carte des secteurs »: published sectors of the participant's city, places left, reservation. */
export function SectorReservation() {
  const { profile, setProfile, reload } = useParticipant();
  const [version, setVersion] = useState(0);
  const loader = useCallback((signal: AbortSignal) => listReservableSectors(signal), []);
  const { state: sectors } = useAsync(loader, version);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const data = profile.status === "success" ? profile.data : null;
  const participant = data?.participant;
  if (!data || !participant) return null;

  const reservedId = data.reservation?.sector.id ?? null;
  const features = sectors.status === "success" ? sectors.data.features : [];
  const placesLeft = features.reduce((total, feature) => total + feature.properties.remaining, 0);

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

  const reserve = (sectorId: number) =>
    void run(async () => {
      setProfile(await reserveSector(sectorId));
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
        title="Carte des secteurs"
        text={`Choisis le secteur de ${participant.city.name} où tu photographieras le patrimoine${data.team ? ` avec l'équipe « ${data.team.name} »` : ""}. Une équipe ou un participant seul occupe une place.`}
        pills={
          sectors.status === "success" && (
            <>
              <Pill>{features.length} secteur(s) ouvert(s)</Pill>
              <Pill>{placesLeft} place(s) restante(s)</Pill>
            </>
          )
        }
      />

      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-6 lg:grid-cols-[1fr_22rem]">
        <div className="h-[55vh] min-h-80 lg:h-[calc(100dvh-16rem)]">
          {sectors.status === "success" && <ContestSectorMap sectors={sectors.data} selectedId={selectedId} reservedId={reservedId} onSelect={setSelectedId} />}
        </div>

        <aside className="space-y-3" aria-label="Secteurs">
          {!participant.can_participate && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
              L&apos;autorisation parentale est en attente : tu pourras réserver dès qu&apos;elle sera accordée (voir l&apos;accueil).
            </p>
          )}
          {data.reservation && (
            <div className="rounded-lg border border-heritage-sky-deep/40 bg-heritage-sky/10 p-3 text-sm">
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="size-4 text-heritage-sky-deep" aria-hidden />
                Réservé : {data.reservation.sector.code} · {data.reservation.sector.name}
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
          {sectors.status === "loading" && <p className="text-sm text-heritage-ink/60">Chargement des secteurs…</p>}
          {sectors.status === "error" && <p className="text-sm text-heritage-red">{sectors.error.message}</p>}
          {sectors.status === "success" && features.length === 0 && (
            <p className="text-sm text-heritage-ink/60">Aucun secteur n&apos;est encore ouvert dans ta ville. Reviens bientôt !</p>
          )}
          <ul className="max-h-[calc(100dvh-20rem)] space-y-2 overflow-y-auto">
            {features.map(({ properties: sector }) => {
              const reserved = sector.id === reservedId;
              const full = sector.remaining <= 0 && !reserved;
              return (
                <li key={sector.id}>
                  <div
                    className={cn(
                      "rounded-lg border bg-white p-3 text-sm",
                      selectedId === sector.id ? "border-heritage-sky-deep ring-2 ring-heritage-sky-deep/30" : "border-heritage-sand",
                    )}
                  >
                    <button type="button" onClick={() => setSelectedId(sector.id)} className="flex w-full items-start gap-2 text-left">
                      <MapPinned className={cn("mt-0.5 size-4 shrink-0", full ? "text-gray-400" : "text-heritage-green")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {sector.code} · {sector.name}
                        </span>
                        <span className="text-heritage-ink/60">
                          {sector.district ?? "Commune non précisée"} · {full ? "complet" : `${sector.remaining} place(s) sur ${sector.capacity}`}
                        </span>
                      </span>
                    </button>
                    {participant.can_participate && !reserved && !full && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => reserve(sector.id)}
                        className="mt-2 w-full rounded-md bg-heritage-green px-3 py-1.5 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60"
                      >
                        {data.reservation ? "Choisir ce secteur à la place" : "Réserver ce secteur"}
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
