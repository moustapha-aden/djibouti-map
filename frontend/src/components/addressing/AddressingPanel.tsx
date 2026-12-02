import { Check, Crosshair, Plus, Smartphone, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { FormField, INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { useMap } from "@/hooks/useMap";
import { extractStreetGeometry } from "@/lib/geojson";
import { HttpError, toError } from "@/lib/http";
import { cn } from "@/lib/cn";
import {
  addressPhotoUrl,
  createStreet,
  deleteStreet,
  listAddresses,
  listStreets,
  rejectAddress,
  validateAddress,
} from "@/services/addressingService";
import type { Address, AddressStatus, StreetGeometry, StreetStatus } from "@/types/addressing";
import type { StatusTone } from "@/types/ui";

type Tab = "queue" | "mine" | "streets";

/** Stable loader for useAsync (module level). */
const loadAllStreets = (signal: AbortSignal) => listStreets({}, signal);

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

function StreetManager() {
  const { can } = useAuth();
  const { notifyDataChanged } = useGeography();
  const canManage = can("manage_geography");
  const canCertify = can("certify_data");
  const { state, reload } = useAsync(loadAllStreets);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<StreetStatus>("proposed");
  const [source, setSource] = useState("");
  const [geometry, setGeometry] = useState<StreetGeometry | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const readFile = async (file: File | undefined) => {
    setErrors({});
    setGeometry(null);
    if (!file) return;
    try {
      const extracted = extractStreetGeometry(JSON.parse(await file.text()));
      if (extracted.ok) setGeometry(extracted.geometry);
      else setErrors({ geometry: [extracted.error] });
    } catch {
      setErrors({ geometry: ["Le fichier n'est pas un JSON valide."] });
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      await createStreet({ name, code, status, source: source || null, ...(geometry ? { geometry } : {}) });
      setCreating(false);
      setName("");
      setCode("");
      setSource("");
      setGeometry(null);
      reload();
      notifyDataChanged();
    } catch (failure) {
      if (failure instanceof HttpError && Object.keys(failure.fieldErrors).length > 0) setErrors(failure.fieldErrors);
      else setMessage(toError(failure).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    setMessage(null);
    try {
      await deleteStreet(id);
      reload();
      notifyDataChanged();
    } catch (failure) {
      setMessage(toError(failure).message);
    }
  };

  return (
    <div className="space-y-3">
      {canManage && !creating && (
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)} className="w-full">
          Ajouter une rue
        </Button>
      )}
      {creating && (
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3 rounded-lg border border-border p-3" noValidate aria-label="Nouvelle rue">
          <FormField label="Nom de la rue" required errors={errors.name}>
            {(control) => <input {...control} value={name} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} />}
          </FormField>
          <FormField label="Code" required errors={errors.code} hint="Lettres, chiffres, tirets (ex. BAL-R12).">
            {(control) => <input {...control} value={code} onChange={(event) => setCode(event.target.value)} className={INPUT_CLASS} />}
          </FormField>
          <FormField label="Statut du nom" errors={errors.status}>
            {(control) => (
              <select {...control} value={status} onChange={(event) => setStatus(event.target.value as StreetStatus)} className={INPUT_CLASS}>
                <option value="proposed">Proposée</option>
                {canCertify && <option value="validated">Validée par la commune</option>}
              </select>
            )}
          </FormField>
          <FormField label="Source / décision communale" required={status === "validated"} errors={errors.source}>
            {(control) => <input {...control} value={source} onChange={(event) => setSource(event.target.value)} className={INPUT_CLASS} />}
          </FormField>
          <FormField label="Tracé (fichier GeoJSON, facultatif)" errors={errors.geometry} hint={geometry ? `Tracé chargé : ${geometry.type}.` : "LineString ou MultiLineString en WGS 84. Aucun tracé n'est dessiné à la main."}>
            {(control) => <input {...control} type="file" accept=".geojson,.json,application/geo+json,application/json" onChange={(event) => void readFile(event.target.files?.[0])} className="text-xs" />}
          </FormField>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCreating(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer la rue"}
            </Button>
          </div>
        </form>
      )}
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" &&
        (state.data.length === 0 ? (
          <p className="text-xs text-muted">Aucune rue enregistrée. Les noms de rue sont décidés par la commune.</p>
        ) : (
          <ul className="divide-y divide-border" aria-label="Rues">
            {state.data.map((street) => (
              <li key={street.id} className="flex items-start justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{street.name}</p>
                  <p className="text-muted">
                    {street.code} · {street.addresses_count} adresse(s){street.has_geometry ? " · tracé" : " · sans tracé"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <StatusBadge tone={street.status === "validated" ? "success" : "warning"}>{street.status_label}</StatusBadge>
                  {canManage && street.addresses_count === 0 && (street.status !== "validated" || canCertify) && (
                    <button type="button" aria-label={`Supprimer la rue ${street.name}`} onClick={() => void remove(street.id)} className="rounded p-1 text-muted hover:text-danger">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ))}
    </div>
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
    ...(canReview ? [{ id: "queue" as const, label: "À valider" }] : []),
    { id: "mine", label: "Mes relevés" },
    { id: "streets", label: "Rues" },
  ];
  const [tab, setTab] = useState<Tab>(tabs[0].id);

  return (
    <div className="space-y-3">
      <Link href="/terrain" className="flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-hover">
        <Smartphone className="size-4" aria-hidden />
        Ouvrir la saisie terrain (mobile)
      </Link>
      <div role="tablist" aria-label="Adressage" className="grid grid-cols-3 gap-1">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("rounded-md px-2 py-1.5 text-xs font-medium", tab === id ? "bg-accent/15 text-accent" : "text-muted hover:bg-surface-hover")}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "queue" && <AddressList status="proposed" review />}
      {tab === "mine" && <AddressList mine review={false} />}
      {tab === "streets" && <StreetManager />}
    </div>
  );
}
