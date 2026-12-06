import { Satellite } from "lucide-react";

import { useImageryInfo } from "@/hooks/useImageryInfo";
import { cn } from "@/lib/cn";
import type { EsriImageryRecord, ImageryInfo } from "@/types/map";

/** "2024-02-05" → "05/02/2024" (calendar date, no time zone conversion). */
export function formatAcquisitionDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

function formatResolution(meters: number): string {
  return `${meters.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} m`;
}

/** e.g. "Vivid Advanced · Vantor · GE01 · 0,46 m" (Esri repeats some names across fields). */
function sourceLine(record: EsriImageryRecord): string {
  const parts = [
    record.product,
    record.vendor,
    record.sensor,
    record.resolutionMeters !== null ? formatResolution(record.resolutionMeters) : null,
  ].filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(" · ");
}

function Lines({ info }: { info: ImageryInfo }) {
  if (info.kind === "static") {
    return (
      <>
        <span className="font-medium text-foreground">{info.title}</span>
        <span>{info.detail}</span>
      </>
    );
  }

  if (info.status === "loading") return <span>Recherche de la date de prise de vue…</span>;
  if (info.status === "error") return <span>Date de prise de vue indisponible</span>;

  const { record, beyondNativeZoom } = info;
  return (
    <>
      {record.acquisitionDate ? (
        <span className="font-medium text-foreground">Prise de vue : {formatAcquisitionDate(record.acquisitionDate)}</span>
      ) : (
        <span className="font-medium text-foreground">Date de prise de vue non fournie par Esri</span>
      )}
      <span>{sourceLine(record)}</span>
      {beyondNativeZoom && <span>Pas d&apos;image plus détaillée au-delà du zoom {record.maxZoom}</span>}
      <span className="text-[10px]">
        {record.release ? `Publiée par Esri : ${record.release} · ` : ""}au centre de la carte
      </span>
    </>
  );
}

/**
 * Acquisition date of the satellite imagery (satellite and hybrid base maps), read from the
 * provider's metadata at the map center. The publication release is shown separately.
 */
export function ImageryInfoBadge() {
  const info = useImageryInfo();
  if (!info) return null;

  const updating = info.kind === "esri" && info.status === "ready" && info.updating;

  return (
    <div
      data-testid="imagery-info"
      aria-label="Date de prise de vue de l'imagerie satellite"
      className={cn(
        "pointer-events-none absolute left-3 top-11 z-10 flex max-w-[min(20rem,calc(100%-5rem))] items-start gap-2 rounded-md border border-border bg-surface/90 px-2.5 py-1.5 text-[11px] leading-snug text-muted shadow backdrop-blur transition-opacity",
        updating && "opacity-60",
      )}
    >
      <Satellite className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <Lines info={info} />
      </span>
    </div>
  );
}
