"use client";

import { Crosshair, MapPin } from "lucide-react";

import { DirectionsPanel } from "@/components/map/DirectionsPanel";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { GEO_LEVELS } from "@/config/geography";
import { useGeography } from "@/hooks/useGeography";
import { addressPhotoUrl } from "@/services/addressingService";
import type { Address } from "@/types/addressing";
import type { StatusTone } from "@/types/ui";

const STATUS_TONE: Record<Address["status"], StatusTone> = { proposed: "warning", validated: "success", rejected: "danger" };

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

/** Information panel of an address (house) clicked on the map. */
export function AddressDetailsView({ address }: { address: Address }) {
  const { select, selectAddress } = useGeography();
  const areas = (["neighborhood", "district", "region"] as const).flatMap((level) => {
    const area = address.areas?.[level];
    return area ? [{ level, area }] : [];
  });

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-4">
      <div>
        <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-accent">
          <MapPin className="size-3.5" aria-hidden />
          Adresse
        </p>
        <h3 className="mt-1 text-lg font-semibold">{address.label ?? "Adresse sans numéro"}</h3>
        <div className="mt-2">
          <StatusBadge tone={STATUS_TONE[address.status]}>{address.status_label}</StatusBadge>
        </div>
      </div>

      {address.has_photo && (
        // eslint-disable-next-line @next/next/no-img-element -- private API photo sent with the session cookie
        <img src={addressPhotoUrl(address.id)} alt={`Porte : ${address.label ?? "adresse"}`} className="max-h-52 w-full rounded-lg object-cover" />
      )}

      <dl className="divide-y divide-border text-xs">
        <Detail label="Numéro">{address.number ?? <span className="text-muted">Pas encore de numéro</span>}</Detail>
        <Detail label="Rue">{address.street?.name ?? <span className="text-muted">Rue non renseignée</span>}</Detail>
        {areas.map(({ level, area }) => (
          <Detail key={level} label={GEO_LEVELS[level].label}>
            <button type="button" onClick={() => select({ level, id: area.id })} className="text-accent hover:underline">
              {area.name}
            </button>
          </Detail>
        ))}
        <Detail label="Position">
          <span className="font-mono text-[11px]">
            {address.location.latitude.toFixed(6)}, {address.location.longitude.toFixed(6)}
          </span>
        </Detail>
        {address.validated_at && <Detail label="Validée le">{new Date(address.validated_at).toLocaleDateString("fr-FR")}</Detail>}
      </dl>

      <div className="flex flex-wrap gap-2">
        <Button icon={Crosshair} onClick={() => selectAddress(address.id, { fit: true })}>
          Centrer
        </Button>
        <DirectionsPanel destination={address.location} name={address.label ?? "cette adresse"} />
      </div>
    </div>
  );
}
