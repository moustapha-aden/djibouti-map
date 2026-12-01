import { DatasetStatusBadge } from "@/components/geography/DatasetStatusBadge";
import { BackendStatusIndicator } from "@/components/layout/BackendStatusIndicator";
import { GEO_DATASETS } from "@/config/datasets";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";
import type { DatasetAvailabilityMap } from "@/types/geography";

interface OverviewPanelProps {
  backend: AsyncState<BackendStatus>;
  datasets: AsyncState<DatasetAvailabilityMap>;
}

export function OverviewPanel({ backend, datasets }: OverviewPanelProps) {
  return (
    <div className="space-y-6">
      <p className="text-sm leading-relaxed text-muted">
        Explorez le territoire de Djibouti, ses régions, ses districts et les quartiers de Djibouti-ville.
      </p>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Services</h3>
        <BackendStatusIndicator backend={backend} />
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Données géographiques</h3>
        {datasets.status === "error" ? (
          <p role="alert" className="text-xs text-danger">
            Impossible de vérifier les données : {datasets.error.message}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {Object.values(GEO_DATASETS).map((dataset) => (
              <li key={dataset.level} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span>{dataset.label}</span>
                <DatasetStatusBadge
                  availability={datasets.status === "success" ? datasets.data[dataset.level] : undefined}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
