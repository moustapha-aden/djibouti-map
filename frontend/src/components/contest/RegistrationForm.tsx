"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";

import { CONTEST_LOGIN_PATH, CONTEST_SPACE_PATH } from "@/config/contest";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useContest } from "@/hooks/useContest";
import { HttpError, toError } from "@/lib/http";
import { getMyProfile, listContestCities, listContestSchools, registerParticipant } from "@/services/contestService";

import { PHOTO_ERROR_CLASS, PHOTO_INPUT_CLASS, PHOTO_LABEL_CLASS } from "./LoginLayout";

const loadCities = (signal: AbortSignal) => listContestCities(signal);

/** Age in full years today. */
function ageOn(birthDate: string): number | null {
  const birth = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age -= 1;
  return age;
}

function Field({ id, label, errors, children }: { id: string; label: string; errors?: string[]; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={PHOTO_LABEL_CLASS}>
        {label}
      </label>
      {children}
      {errors?.map((error) => (
        <p key={error} className={PHOTO_ERROR_CLASS}>
          {error}
        </p>
      ))}
    </div>
  );
}

/**
 * Registration of a participant logged in by SMS: identity, city (open cities only), school of
 * that city, the parent's number for a minor, and acceptance of the rules.
 */
export function RegistrationForm() {
  const router = useRouter();
  const { status, user } = useAuth();
  const { config, showSimulatedSms } = useContest();
  const { state: cities } = useAsync(loadCities);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [cityId, setCityId] = useState<number | null>(null);
  const [schoolId, setSchoolId] = useState<number | null>(null);
  const [guardianPhone, setGuardianPhone] = useState("");
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Not logged in → SMS login; already registered → own space.
  useEffect(() => {
    if (status !== "ready") return;
    if (!user) {
      router.replace(CONTEST_LOGIN_PATH);
      return;
    }
    if (user.role !== "participant") return;
    const controller = new AbortController();
    getMyProfile(controller.signal).then(
      (profile) => {
        if (profile.registered) router.replace(CONTEST_SPACE_PATH);
      },
      () => undefined,
    );
    return () => controller.abort();
  }, [status, user, router]);

  const schoolsLoader = useCallback((signal: AbortSignal) => (cityId ? listContestSchools({ cityId }, signal) : Promise.resolve([])), [cityId]);
  const { state: schools } = useAsync(schoolsLoader);

  const openCities = useMemo(() => (cities.status === "success" ? cities.data.filter((city) => city.registration_open) : []), [cities]);
  const majority = config.status === "success" ? config.data.majority_age : 18;
  const age = birthDate ? ageOn(birthDate) : null;
  const minor = age !== null && age < majority;

  if (status === "loading" || !user) return <p className="text-white/90 heritage-text-shadow">Vérification de la session…</p>;
  if (user.role !== "participant") {
    return (
      <p className="text-white heritage-text-shadow">
        Vous êtes connecté avec un compte du personnel. L&apos;inscription au concours se fait avec un numéro de téléphone.
      </p>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (cityId === null) {
      setErrors({ city_id: ["Choisissez votre ville."] });
      return;
    }
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const result = await registerParticipant({
        first_name: firstName,
        last_name: lastName,
        birth_date: birthDate,
        city_id: cityId,
        school_id: schoolId,
        rules_accepted: rulesAccepted,
        guardian_phone: minor ? guardianPhone : null,
      });
      if (result.simulated_sms) showSimulatedSms(result.simulated_sms);
      router.replace(CONTEST_SPACE_PATH);
    } catch (failure) {
      if (failure instanceof HttpError && Object.keys(failure.fieldErrors).length > 0) setErrors(failure.fieldErrors);
      else setMessage(toError(failure).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="first-name" label="Prénom" errors={errors.first_name}>
          <input id="first-name" autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} className={PHOTO_INPUT_CLASS} maxLength={100} />
        </Field>
        <Field id="last-name" label="Nom" errors={errors.last_name}>
          <input id="last-name" autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} className={PHOTO_INPUT_CLASS} maxLength={100} />
        </Field>
      </div>
      <Field id="birth-date" label="Date de naissance" errors={errors.birth_date}>
        <input id="birth-date" type="date" autoComplete="bday" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} className={`${PHOTO_INPUT_CLASS} [color-scheme:dark]`} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="city" label="Ville" errors={errors.city_id}>
          <select
            id="city"
            value={cityId ?? ""}
            onChange={(event) => {
              setCityId(event.target.value ? Number(event.target.value) : null);
              setSchoolId(null);
            }}
            className={PHOTO_INPUT_CLASS}
          >
            <option value="">Choisir…</option>
            {openCities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="school" label="Établissement (facultatif)" errors={errors.school_id}>
          <select id="school" value={schoolId ?? ""} onChange={(event) => setSchoolId(event.target.value ? Number(event.target.value) : null)} disabled={cityId === null} className={PHOTO_INPUT_CLASS}>
            <option value="">Aucun / pas élève</option>
            {schools.status === "success" &&
              schools.data.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}
                </option>
              ))}
          </select>
        </Field>
      </div>
      {cities.status === "success" && openCities.length === 0 && (
        <p className={PHOTO_ERROR_CLASS}>Les inscriptions ne sont encore ouvertes dans aucune ville. Reviens bientôt !</p>
      )}

      {minor && (
        <div className="space-y-2 rounded-lg border border-white/50 p-3">
          <p className="text-sm text-white heritage-text-shadow">
            Tu as moins de {majority} ans : un parent doit t&apos;autoriser. Il recevra un code par SMS que tu saisiras ensuite. Sinon, le référent
            de ton établissement pourra valider ton inscription.
          </p>
          <Field id="guardian-phone" label="Numéro de mobile d'un parent" errors={errors.guardian_phone}>
            <input id="guardian-phone" type="tel" inputMode="tel" placeholder="77 12 34 56" value={guardianPhone} onChange={(event) => setGuardianPhone(event.target.value)} className={PHOTO_INPUT_CLASS} />
          </Field>
        </div>
      )}

      <label className="flex items-start gap-2 text-sm text-white heritage-text-shadow">
        <input type="checkbox" checked={rulesAccepted} onChange={(event) => setRulesAccepted(event.target.checked)} className="mt-1 size-4 shrink-0" />
        <span>
          J&apos;accepte le règlement du concours et la cession des droits sur mes photos
          {config.status === "success" ? ` (version ${config.data.rules_version})` : ""}.
        </span>
      </label>
      {errors.rules_accepted?.map((error) => (
        <p key={error} className={PHOTO_ERROR_CLASS}>
          {error}
        </p>
      ))}
      {message && (
        <p role="alert" className={PHOTO_ERROR_CLASS}>
          {message}
        </p>
      )}
      <button type="submit" disabled={busy} className="w-full rounded-md bg-heritage-green px-4 py-3 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60">
        {busy ? "Inscription…" : "Je m'inscris"}
      </button>
    </form>
  );
}
