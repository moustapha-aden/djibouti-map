import { GEO_DATASETS } from "@/config/datasets";
import type { AsyncState } from "@/types/async";
import type { DatasetAvailabilityMap, GeoLevel } from "@/types/geography";

import { DatasetStatusBadge } from "./DatasetStatusBadge";
import { MissingDataNotice } from "./MissingDataNotice";

interface GeographyLevelPanelProps {
  level: GeoLevel;
  datasets: AsyncState<DatasetAvailabilityMap>;
}

export function GeographyLevelPanel({ level, datasets }: GeographyLevelPanelProps) {
  const dataset = GEO_DATASETS[level];

  if (datasets.status === "error") {
    return (
      <p role="alert" className="text-xs text-danger">
        Impossible de vérifier les données : {datasets.error.message}
      </p>
    );
  }

  const availability = datasets.status === "success" ? datasets.data[level] : undefined;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">Source : {dataset.path}</span>
        <DatasetStatusBadge availability={availability} />
      </div>

      {availability && availability.status !== "available" && (
        <MissingDataNotice dataset={dataset} availability={availability} />
      )}

      {availability?.status === "available" && (
        <p className="text-xs text-muted">
          {availability.featureCount} entités disponibles. La liste et la sélection sur la carte seront
          activées avec l&apos;intégration des couches géographiques.
        </p>
      )}
    </div>
  );
}
