import { Plus, Search } from "lucide-react";
import { useCallback, useState } from "react";

import { DataStatusBadge } from "@/components/geography/AreaBadges";
import { ReadOnlyNotice } from "@/components/auth/ReadOnlyNotice";
import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { FACILITY_CATEGORIES, FACILITY_CATEGORY_IDS, UNNAMED_FACILITY } from "@/config/infrastructure";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { useDebouncedValue } from "@/hooks/useGeographyData";
import { useFacilityList, useFacilitySummary } from "@/hooks/useInfrastructureData";
import { cn } from "@/lib/cn";
import { getFacility } from "@/services/infrastructureService";
import type { FacilityCategory } from "@/types/infrastructure";

import { FacilityForm } from "./FacilityForm";

function EditFacilityForm({ id }: { id: number }) {
  const loader = useCallback((signal: AbortSignal) => getFacility(id, signal), [id]);
  const { state } = useAsync(loader);

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement…</p>;
  if (state.status === "error") {
    return (
      <p role="alert" className="text-xs text-danger">
        {state.error.message}
      </p>
    );
  }
  return <FacilityForm key={id} facility={state.data} />;
}

/** Public facilities: category filters with counts, text filter, list and forms. */
export function InfrastructureExplorer() {
  const { facilityForm, openFacilityForm, selectFacility, selectedFacilityId } = useGeography();
  const { can } = useAuth();
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<FacilityCategory[]>([]);
  const debouncedQuery = useDebouncedValue(query.trim(), 250);
  const { state: summary } = useFacilitySummary();
  const { state: list, reload } = useFacilityList({ q: debouncedQuery, categories });

  if (facilityForm) {
    return facilityForm.mode === "edit" ? <EditFacilityForm id={facilityForm.id} /> : <FacilityForm />;
  }

  const toggleCategory = (category: FacilityCategory) =>
    setCategories((current) =>
      current.includes(category) ? current.filter((item) => item !== category) : [...current, category],
    );

  return (
    <div className="space-y-3">
      {can("manage_geography") ? (
        <Button variant="primary" icon={Plus} onClick={() => openFacilityForm({ mode: "create" })} className="w-full">
          Ajouter un équipement
        </Button>
      ) : (
        <ReadOnlyNotice />
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nom, type ou adresse…"
          aria-label="Filtrer les équipements"
          className={`${INPUT_CLASS} pl-8`}
        />
      </div>

      <div role="group" aria-label="Catégories" className="flex flex-wrap gap-1.5">
        {FACILITY_CATEGORY_IDS.map((id) => {
          const { label, color, icon: Icon } = FACILITY_CATEGORIES[id];
          const active = categories.includes(id);
          const count = summary.status === "success" ? summary.data.by_category[id] : null;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleCategory(id)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] transition-colors",
                active ? "border-transparent text-canvas" : "border-border text-muted hover:text-foreground",
              )}
              style={active ? { backgroundColor: color } : undefined}
            >
              <Icon className="size-3" aria-hidden style={active ? undefined : { color }} />
              {label}
              {count !== null && <span className="font-mono opacity-80">{count}</span>}
            </button>
          );
        })}
      </div>

      {list.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}
      {list.status === "error" && (
        <div role="alert" className="space-y-2 text-xs text-danger">
          <p>Impossible de charger les équipements : {list.error.message}</p>
          <Button onClick={reload}>Réessayer</Button>
        </div>
      )}

      {list.status === "success" &&
        (list.data.data.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs leading-relaxed text-muted">
            {debouncedQuery || categories.length > 0
              ? "Aucun équipement pour ces critères."
              : "Aucun équipement enregistré. Ajoutez-en un, ou importez les équipements publics d'OpenStreetMap (commande « php artisan infrastructure:import-osm »)."}
          </p>
        ) : (
          <>
            <p className="text-xs text-muted">
              {list.data.meta.total} équipement{list.data.meta.total > 1 ? "s" : ""}
              {list.data.meta.total > list.data.data.length && ` · ${list.data.data.length} premiers affichés, affinez la recherche`}
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {list.data.data.map((facility) => {
                const { color } = FACILITY_CATEGORIES[facility.category];
                const selected = facility.id === selectedFacilityId;
                return (
                  <li key={facility.id} className={cn(selected && "bg-accent/10")}>
                    <button
                      type="button"
                      onClick={() => selectFacility(facility.id)}
                      aria-current={selected ? "true" : undefined}
                      className="w-full px-3 py-2.5 text-left hover:bg-surface-hover"
                    >
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                        <span className={cn("truncate text-sm", !facility.name && "italic text-muted")}>
                          {facility.name ?? UNNAMED_FACILITY}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center gap-2 pl-4.5">
                        <span className="truncate text-xs text-muted">
                          {[facility.subcategory, facility.address].filter(Boolean).join(" · ") || FACILITY_CATEGORIES[facility.category].label}
                        </span>
                        <span className="ml-auto shrink-0">
                          <DataStatusBadge status={facility.data_status} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ))}
    </div>
  );
}
