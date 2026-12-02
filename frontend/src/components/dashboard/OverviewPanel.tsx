import { DataStatusBadge } from "@/components/geography/AreaBadges";
import { BackendStatusIndicator } from "@/components/layout/BackendStatusIndicator";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { GEO_LEVELS } from "@/config/geography";
import { FACILITY_CATEGORIES, FACILITY_CATEGORY_IDS } from "@/config/infrastructure";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { useGeographySummary } from "@/hooks/useGeographyData";
import { useFacilitySummary } from "@/hooks/useInfrastructureData";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";
import type { DataStatus, GeoLevel } from "@/types/geography";

const LEVELS: readonly GeoLevel[] = ["region", "district", "neighborhood"];

export function OverviewPanel({ backend }: { backend: AsyncState<BackendStatus> }) {
  const { state: summary, reload } = useGeographySummary();
  const { openForm } = useGeography();
  const canManage = useAuth().can("manage_geography");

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
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Données administratives</h3>

        {summary.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
        {summary.status === "error" && (
          <div role="alert" className="space-y-2 text-xs text-danger">
            <p>Impossible de charger la couverture : {summary.error.message}</p>
            <Button onClick={reload}>Réessayer</Button>
          </div>
        )}

        {summary.status === "success" && (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {LEVELS.map((level) => {
              const config = GEO_LEVELS[level];
              const counts = summary.data[level];
              return (
                <li key={level} className="space-y-2 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-sm" style={{ backgroundColor: config.color }} aria-hidden />
                      {config.plural}
                    </span>
                    {counts.total === 0 ? (
                      <StatusBadge tone="warning">Données manquantes</StatusBadge>
                    ) : (
                      <span className="text-xs text-muted">
                        {counts.total} · {counts.with_geometry} avec géométrie
                      </span>
                    )}
                  </div>
                  {counts.total > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.entries(counts.by_status) as [DataStatus, number][])
                        .filter(([, count]) => count > 0)
                        .map(([status, count]) => (
                          <span key={status} className="inline-flex items-center gap-1 text-xs text-muted">
                            <DataStatusBadge status={status} /> {count}
                          </span>
                        ))}
                    </div>
                  ) : (
                    canManage && <button
                      type="button"
                      onClick={() => openForm({ level, mode: "import" })}
                      className="text-xs text-accent hover:underline"
                    >
                      Importer des {config.plural.toLowerCase()} (GeoJSON)
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <FacilityOverview />
    </div>
  );
}

/** Facility counts per category. */
function FacilityOverview() {
  const { state: summary } = useFacilitySummary();
  const { openFacilityForm } = useGeography();
  const canManage = useAuth().can("manage_geography");

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Équipements publics</h3>
      {summary.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {summary.status === "error" && (
        <p role="alert" className="text-xs text-danger">
          Impossible de charger les équipements : {summary.error.message}
        </p>
      )}
      {summary.status === "success" &&
        (summary.data.total === 0 ? (
          <div className="space-y-1 rounded-lg border border-border px-3 py-2.5 text-xs">
            <StatusBadge tone="warning">Données manquantes</StatusBadge>
            <p className="text-muted">
              Ajoutez des équipements, ou importez ceux d&apos;OpenStreetMap avec « php artisan infrastructure:import-osm ».
            </p>
            {canManage && (
              <button type="button" onClick={() => openFacilityForm({ mode: "create" })} className="text-accent hover:underline">
                Ajouter un équipement
              </button>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-1.5">
            {FACILITY_CATEGORY_IDS.map((id) => {
              const { label, color, icon: Icon } = FACILITY_CATEGORIES[id];
              return (
                <li key={id} className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-xs">
                  <Icon className="size-3.5 shrink-0" style={{ color }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <span className="font-mono text-muted">{summary.data.by_category[id]}</span>
                </li>
              );
            })}
          </ul>
        ))}
    </section>
  );
}
