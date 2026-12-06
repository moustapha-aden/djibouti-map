"use client";

import { Camera, ChevronDown, MapPinned, ShieldCheck, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";

import { CONTEST_SPACE_PATH } from "@/config/contest";
import { cityBanner } from "@/config/contestPhotos";
import { useContest } from "@/hooks/useContest";
import { useParticipant } from "@/hooks/useParticipant";
import { HttpError, toError } from "@/lib/http";
import { createTeam, joinTeam, leaveTeam, resendGuardianCode, verifyGuardianCode } from "@/services/contestService";
import type { ParticipantProfile } from "@/types/contest";

const INPUT = "w-full rounded-md border border-heritage-sand bg-white px-3 py-2 focus:border-heritage-sky-deep focus:outline-none";
const PRIMARY = "rounded-md bg-heritage-green px-4 py-2 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60";
const SECONDARY = "rounded-md border border-heritage-sand bg-white px-4 py-2 font-medium hover:bg-heritage-paper disabled:opacity-60";

function messageOf(failure: unknown): string {
  if (failure instanceof HttpError) return Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

function Card({ icon: Icon, title, children }: { icon: typeof Camera; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-heritage-sand bg-white p-5 shadow-sm" aria-label={title}>
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Icon className="size-5 text-heritage-sky-deep" aria-hidden />
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-sm">{children}</div>
    </section>
  );
}

/** A minor types the code received by the parent (or waits for the school referent). */
function ConsentCard({ participant, onChanged }: { participant: NonNullable<ParticipantProfile["participant"]>; onChanged: (profile: ParticipantProfile) => void }) {
  const { showSimulatedSms } = useContest();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onChanged(await verifyGuardianCode(code));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError(null);
    try {
      const answer = await resendGuardianCode();
      if (answer.simulated_sms) showSimulatedSms(answer.simulated_sms);
      setInfo(answer.message ?? "Un nouveau code a été envoyé.");
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card icon={ShieldCheck} title="Autorisation parentale">
      <p>
        Un code a été envoyé par SMS à ton parent ({participant.guardian_phone}). Saisis-le ici pour pouvoir réserver ton secteur.
        {participant.school ? " Le référent de ton établissement peut aussi valider ton inscription." : ""}
      </p>
      <form onSubmit={(event) => void submit(event)} className="flex gap-2">
        <label htmlFor="guardian-code" className="sr-only">
          Code reçu par ton parent
        </label>
        <input
          id="guardian-code"
          inputMode="numeric"
          maxLength={6}
          placeholder="Code à 6 chiffres"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          className={`${INPUT} font-mono tracking-widest`}
        />
        <button type="submit" disabled={busy || code.length !== 6} className={PRIMARY}>
          Valider
        </button>
      </form>
      {error && (
        <p role="alert" className="text-heritage-red">
          {error}
        </p>
      )}
      {info && <p className="text-heritage-green-deep">{info}</p>}
      <button type="button" disabled={busy} onClick={() => void resend()} className="text-heritage-sky-deep underline">
        Renvoyer un code à mon parent
      </button>
    </Card>
  );
}

function TeamCard({ profile, onChanged }: { profile: ParticipantProfile; onChanged: (profile: ParticipantProfile) => void }) {
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const team = profile.team;

  const run = async (action: () => Promise<ParticipantProfile>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await action());
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  if (team) {
    return (
      <Card icon={Users} title={`Équipe « ${team.name} »`}>
        <p>
          Code d&apos;invitation à partager :{" "}
          <span className="rounded bg-heritage-paper px-2 py-1 font-mono text-base font-bold tracking-[0.3em]">{team.invite_code}</span>
        </p>
        <ul className="flex flex-wrap gap-2" aria-label="Membres de l'équipe">
          {team.members.map((member, index) => (
            <li key={`${member.name}-${index}`} className="rounded-full bg-heritage-sky/20 px-3 py-1">
              {member.name}
              {member.is_me ? " (moi)" : ""}
            </li>
          ))}
        </ul>
        <p className="text-heritage-ink/60">
          {team.members.length} membre(s) sur {team.max_members} au maximum.
        </p>
        {error && (
          <p role="alert" className="text-heritage-red">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Quitter l'équipe ? Si tu es le dernier membre, l'équipe et sa réservation seront supprimées.")) void run(leaveTeam);
          }}
          className={SECONDARY}
        >
          Quitter l&apos;équipe
        </button>
      </Card>
    );
  }

  return (
    <Card icon={Users} title="Seul ou en équipe">
      <p>Tu participes seul pour l&apos;instant. Tu peux créer une équipe ou en rejoindre une avec son code.</p>
      {profile.reservation && <p className="text-heritage-ink/60">Rejoindre une équipe annule ta propre réservation : tu prendras le secteur de l&apos;équipe.</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => createTeam(name));
        }}
        className="flex gap-2"
      >
        <label htmlFor="team-name" className="sr-only">
          Nom de la nouvelle équipe
        </label>
        <input id="team-name" placeholder="Nom de l'équipe" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} className={INPUT} />
        <button type="submit" disabled={busy || name.trim().length < 2} className={PRIMARY}>
          Créer
        </button>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => joinTeam(inviteCode));
        }}
        className="flex gap-2"
      >
        <label htmlFor="team-code" className="sr-only">
          Code d&apos;une équipe
        </label>
        <input
          id="team-code"
          placeholder="Code reçu (ex. K7PQ2M)"
          value={inviteCode}
          onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
          maxLength={12}
          className={`${INPUT} font-mono uppercase`}
        />
        <button type="submit" disabled={busy || inviteCode.trim() === ""} className={SECONDARY}>
          Rejoindre
        </button>
      </form>
      {error && (
        <p role="alert" className="text-heritage-red">
          {error}
        </p>
      )}
    </Card>
  );
}

/**
 * Home of the participant space: a full-screen hero with the participant's city, then the
 * parental consent (minors), the reserved sector and the team.
 */
export function ParticipantHome() {
  const { profile, setProfile } = useParticipant();
  const data = profile.status === "success" ? profile.data : null;
  const participant = data?.participant;
  if (!data || !participant) return null;
  const photo = cityBanner(participant.city.name);

  return (
    <>
      <section className="relative isolate flex h-[calc(100dvh-3.5rem)] min-h-[28rem] items-end overflow-hidden bg-heritage-ink">
        <Image src={photo.src} alt="" aria-hidden fill sizes="100vw" loading="eager" fetchPriority="high" className="-z-20 object-cover" />
        {/* Double gradient (left to right, bottom to top) keeps the text readable. */}
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-heritage-ink/85 via-heritage-ink/40 to-transparent" aria-hidden />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-heritage-ink/90 via-transparent to-transparent" aria-hidden />
        <div className="mx-auto w-full max-w-6xl px-4 pb-20 text-white">
          <p className="heritage-rise text-sm font-semibold uppercase tracking-widest text-heritage-sky">{participant.city.name}</p>
          <h1 className="heritage-rise mt-2 text-5xl font-bold leading-tight [animation-delay:120ms] sm:text-7xl">Bonjour {participant.first_name}</h1>
          <p className="heritage-rise mt-4 max-w-xl text-lg text-white/90 [animation-delay:240ms]">
            Ton quartier a une histoire. Choisis ton secteur, puis photographie ce qui fait son patrimoine.
          </p>
        </div>
        <a
          href="#contenu"
          aria-label="Voir mon secteur et mon équipe"
          className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full border border-white/60 p-2 text-white hover:bg-white/10 motion-safe:animate-bounce"
        >
          <ChevronDown className="size-6" aria-hidden />
        </a>
      </section>

      <div id="contenu" className="mx-auto grid max-w-6xl scroll-mt-16 gap-5 px-4 py-10 md:grid-cols-2">
        {participant.guardian_consent_status === "pending" && (
          <div className="md:col-span-2">
            <ConsentCard participant={participant} onChanged={setProfile} />
          </div>
        )}

        <Card icon={MapPinned} title="Mon secteur">
          {data.reservation ? (
            <>
              <p className="text-base">
                <span className="font-semibold">{data.reservation.sector.code}</span> · {data.reservation.sector.name}
              </p>
              <p className="text-heritage-ink/60">{data.reservation.by_team ? "Réservé pour ton équipe." : "Réservé pour toi."}</p>
              <Link href={`${CONTEST_SPACE_PATH}/secteurs`} className="inline-block text-heritage-sky-deep underline">
                Voir sur la carte ou changer de secteur
              </Link>
            </>
          ) : (
            <>
              <p>Tu n&apos;as pas encore de secteur. Choisis-en un sur la carte de {participant.city.name}, dans la limite des places.</p>
              {participant.can_participate ? (
                <Link href={`${CONTEST_SPACE_PATH}/secteurs`} className={`${PRIMARY} inline-block`}>
                  Choisir mon secteur
                </Link>
              ) : (
                <p className="text-heritage-ink/60">La réservation ouvrira dès que l&apos;autorisation parentale sera accordée.</p>
              )}
            </>
          )}
        </Card>

        <TeamCard profile={data} onChanged={setProfile} />

        <Card icon={Camera} title="Mes photos">
          <p>Photographie sur place, dans ton secteur, puis raconte l&apos;histoire du lieu. Sans réseau, la photo attend sur le téléphone.</p>
          {data.reservation && participant.can_participate ? (
            <div className="flex flex-wrap gap-2">
              <Link href={`${CONTEST_SPACE_PATH}/photo`} className={`${PRIMARY} inline-block`}>
                Prendre une photo
              </Link>
              <Link href={`${CONTEST_SPACE_PATH}/envois`} className="inline-block self-center text-heritage-sky-deep underline">
                Mes envois
              </Link>
            </div>
          ) : (
            <p className="text-heritage-ink/60">La prise de vue s&apos;ouvre une fois ton secteur réservé.</p>
          )}
          <p className="text-heritage-ink/60">Ton pseudonyme pour la modération : {participant.pseudonym}. Le jury ne verra jamais ton nom.</p>
        </Card>
      </div>
    </>
  );
}
