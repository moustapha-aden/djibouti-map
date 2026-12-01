import { StatusBadge } from "@/components/ui/StatusBadge";
import { GEO_LEVELS } from "@/config/geography";
import { MAP_LAYERS } from "@/config/layers";
import { useGeographySummary } from "@/hooks/useGeographyData";
import { useMap, useMapController } from "@/hooks/useMap";
import type { GeoLevel, LevelSummary } from "@/types/geography";

function CoverageBadge({ summary }: { summary: LevelSummary | undefined }) {
  if (!summary) return <StatusBadge tone="neutral">…</StatusBadge>;
  if (summary.with_geometry === 0) return <StatusBadge tone="warning">Données manquantes</StatusBadge>;
  return (
    <StatusBadge tone={summary.with_geometry === summary.total ? "success" : "warning"}>
      {summary.with_geometry}/{summary.total} géométries
    </StatusBadge>
  );
}

/** Map layers: administrative layers can be toggled; the others come from the base map. */
export function LayerControl() {
  const { settings } = useMap();
  const { updateSettings } = useMapController();
  const { state: summary } = useGeographySummary();

  const toggle = (level: GeoLevel, visible: boolean) =>
    updateSettings({ geoLayers: { ...settings.geoLayers, [level]: visible } });

  return (
    <div className="space-y-2">
      {summary.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          Couverture indisponible : {summary.error.message}
        </p>
      )}
      <ul className="space-y-1">
        {MAP_LAYERS.map((layer) => {
          const { source } = layer;
          const checkboxId = `layer-${layer.id}`;
          return (
            <li key={layer.id} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-hover">
              <input
                id={checkboxId}
                type="checkbox"
                disabled={source.kind !== "geography"}
                checked={source.kind === "geography" ? settings.geoLayers[source.level] : source.kind === "basemap"}
                onChange={(event) => source.kind === "geography" && toggle(source.level, event.target.checked)}
                className="size-4 accent-(--color-accent) disabled:opacity-40"
              />
              <label htmlFor={checkboxId} className="min-w-0 flex-1">
                <span className="flex items-center gap-2 truncate text-sm">
                  {source.kind === "geography" && (
                    <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: GEO_LEVELS[source.level].color }} aria-hidden />
                  )}
                  {layer.label}
                </span>
                <span className="block truncate text-xs text-muted">{layer.description}</span>
              </label>
              {source.kind === "geography" ? (
                <CoverageBadge summary={summary.status === "success" ? summary.data[source.level] : undefined} />
              ) : source.kind === "basemap" ? (
                <StatusBadge tone="neutral">Fond de carte</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">À venir</StatusBadge>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
