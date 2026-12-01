import { DatasetStatusBadge } from "@/components/geography/DatasetStatusBadge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { MAP_LAYERS } from "@/config/layers";
import type { AsyncState } from "@/types/async";
import type { DatasetAvailabilityMap } from "@/types/geography";

interface LayerControlProps {
  datasets: AsyncState<DatasetAvailabilityMap>;
}

/** Map layer list. Visibility toggles are activated with the layer system (phase 4). */
export function LayerControl({ datasets }: LayerControlProps) {
  return (
    <ul className="space-y-1">
      {MAP_LAYERS.map((layer) => (
        <li key={layer.id} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-hover">
          <input
            type="checkbox"
            disabled
            aria-label={`Afficher la couche ${layer.label}`}
            className="size-4 accent-(--color-accent) disabled:opacity-40"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{layer.label}</p>
            <p className="truncate text-xs text-muted">{layer.description}</p>
          </div>
          {layer.dataset === null ? (
            <StatusBadge tone="neutral">Source à connecter</StatusBadge>
          ) : datasets.status === "error" ? (
            <StatusBadge tone="danger">Erreur</StatusBadge>
          ) : (
            <DatasetStatusBadge
              availability={datasets.status === "success" ? datasets.data[layer.dataset] : undefined}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
