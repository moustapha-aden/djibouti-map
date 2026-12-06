"use client";

import { MessageSquareText, X } from "lucide-react";

import { useContest } from "@/hooks/useContest";

/**
 * Simulation mode only (no SMS provider yet): the API returns the codes instead of sending
 * them, and they are shown here, at the top of every /patrimoine page. The backend refuses
 * this mode in production, so the banner never appears there.
 */
export function SimulatedSmsBanner() {
  const { config, simulatedSms, dismissSimulatedSms } = useContest();

  if (config.status !== "success" || !config.data.sms_simulated) return null;

  return (
    <div role="status" aria-live="polite" className="sticky top-0 z-50 border-b border-amber-300 bg-amber-100 text-amber-950">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-sm">
        <MessageSquareText className="size-4 shrink-0" aria-hidden />
        {simulatedSms ? (
          <p className="flex-1">
            <span className="font-semibold">SMS simulé</span> envoyé au {simulatedSms.to} — code{" "}
            <span className="rounded bg-white px-2 py-0.5 font-mono text-base font-bold tracking-[0.3em]">{simulatedSms.code}</span>
          </p>
        ) : (
          <p className="flex-1">
            <span className="font-semibold">Mode simulation</span> : aucun SMS n&apos;est envoyé. Les codes de connexion s&apos;afficheront ici.
          </p>
        )}
        {simulatedSms && (
          <button
            type="button"
            onClick={dismissSimulatedSms}
            aria-label="Masquer le code"
            className="rounded p-1 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-amber-700"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
