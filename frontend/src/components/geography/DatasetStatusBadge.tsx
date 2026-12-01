import { StatusBadge } from "@/components/ui/StatusBadge";
import type { DatasetAvailability } from "@/types/geography";

interface DatasetStatusBadgeProps {
  /** Undefined while the availability check is running. */
  availability: DatasetAvailability | undefined;
}

export function DatasetStatusBadge({ availability }: DatasetStatusBadgeProps) {
  if (!availability) return <StatusBadge tone="neutral">Vérification…</StatusBadge>;

  switch (availability.status) {
    case "available":
      return <StatusBadge tone="success">{availability.featureCount} entités</StatusBadge>;
    case "missing":
      return <StatusBadge tone="warning">Données manquantes</StatusBadge>;
    case "invalid":
      return <StatusBadge tone="danger">Fichier invalide</StatusBadge>;
  }
}
