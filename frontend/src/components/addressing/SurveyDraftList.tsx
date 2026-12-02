"use client";

import { CheckCircle2, Crosshair, RefreshCw, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { LOGIN_PATH } from "@/hooks/useAuth";
import type { SendOutcome } from "@/hooks/useFieldSurvey";
import type { Street, SurveyDraft } from "@/types/addressing";

interface SurveyDraftListProps {
  drafts: SurveyDraft[];
  streets: Street[];
  online: boolean;
  sending: boolean;
  storageError: string | null;
  onSend: () => Promise<SendOutcome>;
  onRemove: (clientUuid: string) => Promise<void>;
  onClearSent: () => Promise<void>;
  /** Page to come back to after a new login. */
  returnPath: string;
  /** On the map site: centre the map on a survey. */
  onLocate?: (draft: SurveyDraft) => void;
}

/** Surveys stored on the phone, with their sending state. */
export function SurveyDraftList({ drafts, streets, online, sending, storageError, onSend, onRemove, onClearSent, returnPath, onLocate }: SurveyDraftListProps) {
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const pending = drafts.filter((draft) => draft.sync.state !== "sent");

  const send = async () => {
    setSyncMessage(null);
    setSessionExpired(false);
    const outcome = await onSend();
    setSessionExpired(outcome.sessionExpired);
    if (outcome.networkDown) setSyncMessage("Réseau indisponible : les relevés restent sur le téléphone.");
    else if (outcome.sent > 0) setSyncMessage(`${outcome.sent} relevé(s) envoyé(s), en attente de validation par un gestionnaire.`);
  };

  return (
    <section className="space-y-2" aria-label="Relevés du téléphone">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Relevés du téléphone</h3>
        <Button icon={sending ? RefreshCw : Send} variant="primary" disabled={!online || sending || pending.length === 0} onClick={() => void send()} className="py-2 md:py-1.5">
          {sending ? "Envoi…" : `Envoyer (${pending.length})`}
        </Button>
      </div>
      {!online && pending.length > 0 && <p className="text-xs text-warning">Hors ligne : les relevés seront envoyés au retour du réseau.</p>}
      {sessionExpired && (
        <p role="alert" className="text-xs text-danger">
          Session expirée.{" "}
          <Link href={`${LOGIN_PATH}?next=${encodeURIComponent(returnPath)}`} className="underline">
            Reconnectez-vous
          </Link>{" "}
          : les relevés restent sur le téléphone.
        </p>
      )}
      {syncMessage && (
        <p role="status" className="text-xs text-muted">
          {syncMessage}
        </p>
      )}
      {storageError && (
        <p role="alert" className="text-xs text-danger">
          {storageError}
        </p>
      )}
      {drafts.length === 0 ? (
        <p className="text-xs text-muted">Aucun relevé enregistré sur ce téléphone.</p>
      ) : (
        <ul className="divide-y divide-border" aria-label="Relevés">
          {drafts.map((draft) => {
            const street = streets.find((item) => item.id === draft.street_id);
            return (
              <li key={draft.client_uuid} className="flex items-start justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{[draft.number, street?.name].filter(Boolean).join(" ") || "Adresse sans numéro"}</p>
                  <p className="text-muted">
                    {new Date(draft.surveyed_at).toLocaleString("fr-FR")} ·{" "}
                    {draft.accuracy_m === null ? "placée sur la carte" : `± ${Math.round(draft.accuracy_m)} m`}
                    {draft.photo ? " · photo" : ""}
                  </p>
                  {draft.sync.state === "sent" && (
                    <p className="flex items-center gap-1 text-success">
                      <CheckCircle2 className="size-3.5" aria-hidden /> Envoyé (n° {draft.sync.addressId})
                    </p>
                  )}
                  {draft.sync.state === "error" && <p className="text-danger">Refusé : {draft.sync.message}</p>}
                </div>
                <div className="flex shrink-0 items-center">
                  {onLocate && (
                    <button type="button" aria-label="Voir ce relevé sur la carte" onClick={() => onLocate(draft)} className="rounded p-2 text-muted hover:text-accent">
                      <Crosshair className="size-4" aria-hidden />
                    </button>
                  )}
                  {draft.sync.state !== "sent" && (
                    <button type="button" aria-label="Supprimer ce relevé du téléphone" onClick={() => void onRemove(draft.client_uuid)} className="rounded p-2 text-muted hover:text-danger">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {drafts.some((draft) => draft.sync.state === "sent") && (
        <Button variant="ghost" onClick={() => void onClearSent()} className="w-full text-xs">
          Retirer les relevés déjà envoyés
        </Button>
      )}
    </section>
  );
}
