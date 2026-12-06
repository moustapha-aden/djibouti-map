"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { CONTEST_REGISTRATION_PATH, CONTEST_SPACE_PATH } from "@/config/contest";
import { useAuth } from "@/hooks/useAuth";
import { useContest } from "@/hooks/useContest";
import { HttpError, toError } from "@/lib/http";
import { requestLoginCode, verifyLoginCode } from "@/services/contestService";

import { PHOTO_ERROR_CLASS, PHOTO_INPUT_CLASS, PHOTO_LABEL_CLASS } from "./LoginLayout";

function firstError(failure: unknown, field: string): string {
  if (failure instanceof HttpError) return failure.fieldErrors[field]?.[0] ?? Object.values(failure.fieldErrors)[0]?.[0] ?? failure.message;
  return toError(failure).message;
}

/** Login of a participant: phone number, then the 6-digit code received by SMS. No password. */
export function PhoneLoginForm() {
  const router = useRouter();
  const { setUser } = useAuth();
  const { showSimulatedSms } = useContest();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const askCode = async (event?: FormEvent) => {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const answer = await requestLoginCode(phone);
      if (answer.simulated_sms) showSimulatedSms(answer.simulated_sms);
      setInfo(answer.message ?? "Un code vous a été envoyé par SMS.");
      setStep("code");
      setCode("");
    } catch (failure) {
      setError(firstError(failure, "phone"));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await verifyLoginCode(phone, code);
      setUser(result.user);
      router.replace(result.registered ? CONTEST_SPACE_PATH : CONTEST_REGISTRATION_PATH);
    } catch (failure) {
      setError(firstError(failure, "code"));
      setBusy(false);
    }
  };

  if (step === "phone") {
    return (
      <form onSubmit={(event) => void askCode(event)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="contest-phone" className={PHOTO_LABEL_CLASS}>
            Numéro de téléphone mobile
          </label>
          <input
            id="contest-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="77 12 34 56"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            aria-invalid={Boolean(error)}
            className={PHOTO_INPUT_CLASS}
          />
        </div>
        {error && (
          <p role="alert" className={PHOTO_ERROR_CLASS}>
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || phone.trim() === ""} className="w-full rounded-md bg-heritage-green px-4 py-3 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60">
          {busy ? "Envoi…" : "Recevoir un code par SMS"}
        </button>
        <p className="text-sm text-white/85 heritage-text-shadow">Pas de mot de passe : un nouveau code vous est envoyé à chaque connexion.</p>
      </form>
    );
  }

  return (
    <form onSubmit={(event) => void verify(event)} className="space-y-4" noValidate>
      {info && <p className="text-sm text-white/90 heritage-text-shadow">{info}</p>}
      <div className="space-y-1.5">
        <label htmlFor="contest-code" className={PHOTO_LABEL_CLASS}>
          Code reçu par SMS
        </label>
        <input
          id="contest-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="••••••"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
          aria-invalid={Boolean(error)}
          className={`${PHOTO_INPUT_CLASS} text-center font-mono text-2xl tracking-[0.5em]`}
        />
      </div>
      {error && (
        <p role="alert" className={PHOTO_ERROR_CLASS}>
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || code.length !== 6} className="w-full rounded-md bg-heritage-green px-4 py-3 font-semibold text-white hover:bg-heritage-green-deep disabled:opacity-60">
        {busy ? "Vérification…" : "Se connecter"}
      </button>
      <div className="flex justify-between text-sm heritage-text-shadow">
        <button type="button" onClick={() => setStep("phone")} className="text-white/90 underline">
          Changer de numéro
        </button>
        <button type="button" disabled={busy} onClick={() => void askCode()} className="text-white/90 underline">
          Renvoyer un code
        </button>
      </div>
    </form>
  );
}
