import { StatusBadge } from "@/components/ui/StatusBadge";
import { GEO_LEVELS } from "@/config/geography";
import { FACILITY_CATEGORIES, FACILITY_CATEGORY_IDS } from "@/config/infrastructure";
import { MAP_LAYERS } from "@/config/layers";
import { useGeographySummary } from "@/hooks/useGeographyData";
import { useFacilitySummary } from "@/hooks/useInfrastructureData";
import { useMap, useMapController } from "@/hooks/useMap";
import type { GeoLevel, LevelSummary } from "@/types/geography";
import type { FacilityCategory } from "@/types/infrastructure";

function CoverageBadge({ summary }: { summary: LevelSummary | undefined }) {
  if (!summary) return <StatusBadge tone="neutral">…</StatusBadge>;
  if (summary.with_geometry === 0) return <StatusBadge tone="warning">Données manquantes</StatusBadge>;
  return (
    <StatusBadge tone={summary.with_geometry === summary.total ? "success" : "warning"}>
      {summary.with_geometry}/{summary.total} géométries
    </StatusBadge>
  );
}

/** Map layers: administrative areas and facilities can be toggled; the others come from the base map. */
export function LayerControl() {
  const { settings } = useMap();
  const { updateSettings } = useMapController();
  const { state: summary } = useGeographySummary();
  const { state: facilitySummary } = useFacilitySummary();

  const toggleLevel = (level: GeoLevel, visible: boolean) =>
    updateSettings({ geoLayers: { ...settings.geoLayers, [level]: visible } });
  const toggleFacilities = (visible: boolean) => updateSettings({ facilities: { ...settings.facilities, visible } });
  const toggleCategory = (category: FacilityCategory, visible: boolean) =>
    updateSettings({
      facilities: { ...settings.facilities, categories: { ...settings.facilities.categories, [category]: visible } },
    });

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
          const toggleable = source.kind === "geography" || source.kind === "facilities" || source.kind === "addressing";
          const checked =
            source.kind === "geography"
              ? settings.geoLayers[source.level]
              : source.kind === "facilities"
                ? settings.facilities.visible
                : source.kind === "addressing"
                  ? settings.addressing
                  : source.kind === "basemap";

          return (
            <li key={layer.id} className="rounded-md px-2 py-2 hover:bg-surface-hover">
              <div className="flex items-center gap-3">
                <input
                  id={checkboxId}
                  type="checkbox"
                  disabled={!toggleable}
                  checked={checked}
                  onChange={(event) => {
                    if (source.kind === "geography") toggleLevel(source.level, event.target.checked);
                    if (source.kind === "facilities") toggleFacilities(event.target.checked);
                    if (source.kind === "addressing") updateSettings({ addressing: event.target.checked });
                  }}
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
                ) : source.kind === "facilities" ? (
                  facilitySummary.status === "success" && facilitySummary.data.total === 0 ? (
                    <StatusBadge tone="warning">Données manquantes</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">
                      {facilitySummary.status === "success" ? `${facilitySummary.data.total} points` : "…"}
                    </StatusBadge>
                  )
                ) : source.kind === "addressing" ? (
                  <StatusBadge tone="neutral">Validées</StatusBadge>
                ) : source.kind === "basemap" ? (
                  <StatusBadge tone="neutral">Fond de carte</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">À venir</StatusBadge>
                )}
              </div>

              {source.kind === "facilities" && settings.facilities.visible && (
                <ul aria-label="Catégories d'équipements" className="mt-2 space-y-1 pl-7">
                  {FACILITY_CATEGORY_IDS.map((id) => {
                    const { label, color } = FACILITY_CATEGORIES[id];
                    const categoryId = `layer-facility-${id}`;
                    return (
                      <li key={id} className="flex items-center gap-2 text-xs">
                        <input
                          id={categoryId}
                          type="checkbox"
                          checked={settings.facilities.categories[id]}
                          onChange={(event) => toggleCategory(id, event.target.checked)}
                          className="size-3.5 accent-(--color-accent)"
                        />
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                        <label htmlFor={categoryId} className="flex-1">
                          {label}
                        </label>
                        <span className="font-mono text-muted">
                          {facilitySummary.status === "success" ? facilitySummary.data.by_category[id] : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
