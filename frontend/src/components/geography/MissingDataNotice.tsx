import { CircleAlert } from "lucide-react";

import type { DatasetAvailability, GeoDataset } from "@/types/geography";

interface MissingDataNoticeProps {
  dataset: GeoDataset;
  availability: Exclude<DatasetAvailability, { status: "available" }>;
}

export function MissingDataNotice({ dataset, availability }: MissingDataNoticeProps) {
  const detail =
    availability.status === "invalid"
      ? `Le fichier ${dataset.path} n'a pas pu être lu : ${availability.message}`
      : availability.reason === "empty"
        ? `Le fichier ${dataset.path} existe mais ne contient aucune entité.`
        : `Aucun fichier ${dataset.path} n'a été trouvé.`;

  return (
    <div role="status" className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
      <p className="flex items-center gap-2 font-medium text-warning">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        Données non disponibles — {dataset.label}
      </p>
      <p className="mt-2 text-muted">{detail}</p>
      <p className="mt-2 text-muted">
        Aucune frontière n&apos;est générée automatiquement : seules des données géographiques vérifiées
        seront affichées.
      </p>
    </div>
  );
}
