"use client";

import { Search, ShieldCheck } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge, type StatusTone } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { toError } from "@/lib/http";
import { approveGuardianConsent, listReferentParticipants } from "@/services/contestService";
import type { GuardianConsentStatus, ReferentParticipant } from "@/types/contest";

const TONES: Record<GuardianConsentStatus, StatusTone> = { pending: "warning", approved: "success", not_required: "neutral" };

/**
 * Referent of a school (and administrators, for every school): participants registered with the
 * school, pending parental consents first, and manual validation (journaled).
 */
export function ContestConsentPanel() {
  const { user, can } = useAuth();
  const seesAll = can("contest_administer");
  const [status, setStatus] = useState<"" | GuardianConsentStatus>("pending");
  const [q, setQ] = useState("");
  const [version, setVersion] = useState(0);
  const loader = useCallback((signal: AbortSignal) => listReferentParticipants({ status, q }, signal), [status, q]);
  const { state } = useAsync(loader, version);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const approve = async (participant: ReferentParticipant) => {
    const ok = window.confirm(
      `Valider l'autorisation parentale de ${participant.first_name} ${participant.last_name} ? Confirmez d'abord l'accord du parent (${participant.guardian_phone ?? "numéro inconnu"}).`,
    );
    if (!ok) return;
    setBusyId(participant.id);
    setMessage(null);
    try {
      await approveGuardianConsent(participant.id);
      setVersion((value) => value + 1);
    } catch (failure) {
      setMessage(toError(failure).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">
        {seesAll
          ? "Administrateur : participants de tous les établissements."
          : user?.school
            ? `Participants inscrits avec ${user.school.name ?? "votre établissement"}.`
            : "Aucun établissement ne vous est attribué : demandez à un administrateur de le renseigner."}
      </p>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <label className="relative block">
          <span className="sr-only">Rechercher un participant</span>
          <Search className="absolute left-2.5 top-2 size-4 text-muted" aria-hidden />
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Nom ou pseudonyme…" className={`${INPUT_CLASS} pl-8`} />
        </label>
        <select value={status} onChange={(event) => setStatus(event.target.value as "" | GuardianConsentStatus)} className={INPUT_CLASS} aria-label="Filtrer par autorisation">
          <option value="pending">En attente</option>
          <option value="approved">Accordées</option>
          <option value="not_required">Majeurs</option>
          <option value="">Tous</option>
        </select>
      </div>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {state.status === "error" && <p className="text-xs text-danger">{state.error.message}</p>}
      {state.status === "success" && state.data.length === 0 && <p className="text-xs text-muted">Aucun participant.</p>}
      {state.status === "success" && state.data.length > 0 && (
        <ul className="divide-y divide-border" aria-label="Participants">
          {state.data.map((participant) => (
            <li key={participant.id} className="space-y-1.5 py-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {participant.first_name} {participant.last_name}
                  </p>
                  <p className="text-muted">
                    {participant.age} ans · {participant.school?.name ?? "sans établissement"} · {participant.city} · {participant.pseudonym}
                  </p>
                  {participant.guardian_consent_method && <p className="text-muted">{participant.guardian_consent_method}</p>}
                </div>
                <StatusBadge tone={TONES[participant.guardian_consent_status]}>{participant.guardian_consent_label}</StatusBadge>
              </div>
              {participant.guardian_consent_status === "pending" && (
                <Button icon={ShieldCheck} variant="primary" disabled={busyId === participant.id} onClick={() => void approve(participant)} className="px-2 py-1 text-xs">
                  Valider l&apos;autorisation
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
