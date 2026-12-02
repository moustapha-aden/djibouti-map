import { Check, Crosshair, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import { HttpError, toError } from "@/lib/http";
import { cn } from "@/lib/cn";
import { addressPhotoUrl, listAddresses, rejectAddress, validateAddress } from "@/services/addressingService";
import type { Address, AddressStatus } from "@/types/addressing";
import type { StatusTone } from "@/types/ui";

import { FieldSurveyPanel } from "./FieldSurveyPanel";
import { StreetManager } from "./StreetManager";

type Tab = "survey" | "queue" | "mine" | "streets";

const STATUS_TONE: Record<AddressStatus, StatusTone> = { proposed: "warning", validated: "success", rejected: "danger" };

function AddressCard({ address, onChanged, review }: { address: Address; onChanged: () => void; review: boolean }) {
  const { map } = useMap();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (failure) {
      setError(failure instanceof HttpError ? Object.values(failure.fieldErrors).flat().join(" ") || failure.message : toError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="space-y-2 py-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">{address.label ?? "Adresse sans rue ni numéro"}</p>
          <p className="text-muted">
            {address.surveyed_by?.name ?? "Agent inconnu"} · {address.surveyed_at ? new Date(address.surveyed_at).toLocaleString("fr-FR") : ""}
            {address.accuracy_m != null && ` · ± ${Math.round(address.accuracy_m)} m`}
          </p>
        </div>
        <StatusBadge tone={STATUS_TONE[address.status]}>{address.status_label}</StatusBadge>
      </div>
      {address.notes && <p className="text-muted">« {address.notes} »</p>}
      {address.rejection_reason && <p className="text-danger">Motif du rejet : {address.rejection_reason}</p>}
      {address.has_photo && (
        // eslint-disable-next-line @next/next/no-img-element -- private API photo sent with the session cookie
        <img src={addressPhotoUrl(address.id)} alt={`Porte : ${address.label ?? "adresse"}`} loading="lazy" className="max-h-40 w-full rounded-md object-cover" />
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon={Crosshair} onClick={() => map?.flyTo({ center: [address.location.longitude, address.location.latitude], zoom: 18 })}>
          Centrer
        </Button>
        {review && address.status !== "validated" && (
          <>
            <Button icon={Check} variant="primary" disabled={busy} onClick={() => void act(() => validateAddress(address.id))}>
              Valider
            </Button>
            {address.status !== "rejected" && (
              <Button icon={X} variant="ghost" className="text-danger" disabled={busy} onClick={() => setRejecting(true)}>
                Rejeter
              </Button>
            )}
          </>
        )}
      </div>
      {rejecting && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void act(() => rejectAddress(address.id, reason));
          }}
        >
          <textarea
            aria-label="Motif du rejet"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Motif (visible par l'agent) : numéro illisible, mauvaise rue…"
            className={INPUT_CLASS}
          />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRejecting(false)}>Annuler</Button>
            <Button type="submit" variant="danger" disabled={busy || !reason.trim()}>
              Confirmer le rejet
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

function AddressList({ status, mine, review }: { status?: AddressStatus; mine?: boolean; review: boolean }) {
  const { notifyDataChanged } = useGeography();
  const loader = useCallback((signal: AbortSignal) => listAddresses({ status, mine }, signal), [status, mine]);
  const { state, reload } = useAsync(loader);
  const changed = () => {
    reload();
    notifyDataChanged(); // refreshes the public "Adressage" layer of the map
  };

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement…</p>;
  if (state.status === "error") {
    return (
      <p role="alert" className="text-xs text-danger">
        {state.error.message}
      </p>
    );
  }
  if (state.data.data.length === 0) return <p className="text-xs text-muted">Aucune adresse.</p>;

  return (
    <>
      <p className="text-xs text-muted">{state.data.meta.total} adresse(s)</p>
      <ul className="divide-y divide-border" aria-label="Adresses">
        {state.data.data.map((address) => (
          <AddressCard key={`${address.id}-${address.status}`} address={address} onChanged={changed} review={review} />
        ))}
      </ul>
    </>
  );
}

/**
 * Staff addressing workspace: validation queue (managers), own surveys (agents), streets.
 * Every action is checked again by the API and recorded in the activity journal.
 */
export function AddressingPanel() {
  const { can } = useAuth();
  const canReview = can("validate_addresses");
  const tabs: { id: Tab; label: string }[] = [
    { id: "survey", label: "Relever" },
    ...(canReview ? [{ id: "queue" as const, label: "À valider" }] : []),
    { id: "mine", label: "Mes relevés" },
    { id: "streets", label: "Rues" },
  ];
  // Field agents start on the survey, managers on the validation queue.
  const [tab, setTab] = useState<Tab>(canReview ? "queue" : "survey");

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Adressage" className={cn("grid gap-1", tabs.length === 4 ? "grid-cols-4" : "grid-cols-3")}>
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("rounded-md px-1 py-2 text-xs font-medium md:py-1.5", tab === id ? "bg-accent/15 text-accent" : "text-muted hover:bg-surface-hover")}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "survey" && (
        <>
          <FieldSurveyPanel />
          <Link href="/terrain" className="flex items-center justify-center gap-2 text-xs text-muted hover:text-accent">
            <Smartphone className="size-3.5" aria-hidden />
            Sans réseau ? Ouvrir la saisie hors connexion
          </Link>
        </>
      )}
      {tab === "queue" && <AddressList status="proposed" review />}
      {tab === "mine" && <AddressList mine review={false} />}
      {tab === "streets" && <StreetManager />}
    </div>
  );
}
