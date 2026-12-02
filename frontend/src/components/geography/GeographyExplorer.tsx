import { Plus, Search, Upload } from "lucide-react";
import { useCallback, useState } from "react";

import { ReadOnlyNotice } from "@/components/auth/ReadOnlyNotice";
import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { GEO_LEVELS } from "@/config/geography";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { useGeography } from "@/hooks/useGeography";
import { useAreaList, useDebouncedValue } from "@/hooks/useGeographyData";
import { getArea } from "@/services/geographyService";
import type { GeoLevel } from "@/types/geography";

import { AreaForm } from "./AreaForm";
import { AreaList } from "./AreaList";
import { ImportForm } from "./ImportForm";
import { ParentSelect } from "./ParentSelect";

/** Loads the area being edited, then shows the form. */
function EditAreaForm({ level, id }: { level: GeoLevel; id: number }) {
  const loader = useCallback((signal: AbortSignal) => getArea(level, id, signal), [level, id]);
  const { state } = useAsync(loader);

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement…</p>;
  if (state.status === "error") {
    return (
      <p role="alert" className="text-xs text-danger">
        {state.error.message}
      </p>
    );
  }
  return <AreaForm key={`${level}-${id}`} level={level} area={state.data} />;
}

/** List, search, filters and forms of one administrative level. */
export function GeographyExplorer({ level }: { level: GeoLevel }) {
  const config = GEO_LEVELS[level];
  const { selection, select, showChildren, parentFilters, setParentFilter, formTarget, openForm } = useGeography();
  const { can } = useAuth();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query.trim(), 250);
  const parentId = parentFilters[level];
  const { state, reload } = useAreaList(level, { q: debouncedQuery, parentId: parentId ?? null });

  if (formTarget?.level === level) {
    if (formTarget.mode === "edit") return <EditAreaForm level={level} id={formTarget.id} />;
    if (formTarget.mode === "import") return <ImportForm level={level} />;
    return <AreaForm level={level} defaultParentId={parentId} />;
  }

  return (
    <div className="space-y-3">
      {can("manage_geography") ? (
        <div className="flex gap-2">
          <Button variant="primary" icon={Plus} onClick={() => openForm({ level, mode: "create" })} className="flex-1">
            Ajouter
          </Button>
          <Button icon={Upload} onClick={() => openForm({ level, mode: "import" })} className="flex-1">
            Importer
          </Button>
        </div>
      ) : (
        <ReadOnlyNotice />
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Filtrer les ${config.plural.toLowerCase()}…`}
          aria-label={`Filtrer les ${config.plural.toLowerCase()}`}
          className={`${INPUT_CLASS} pl-8`}
        />
      </div>

      {config.parent && (
        <ParentSelect
          level={config.parent}
          value={parentId}
          onChange={(id) => setParentFilter(level, id)}
          emptyLabel={`Tous (${GEO_LEVELS[config.parent].plural.toLowerCase()})`}
          aria-label={`Filtrer par ${GEO_LEVELS[config.parent].label.toLowerCase()}`}
        />
      )}

      {state.status === "loading" && <p className="text-xs text-muted">Chargement…</p>}

      {state.status === "error" && (
        <div role="alert" className="space-y-2 text-xs text-danger">
          <p>Impossible de charger les {config.plural.toLowerCase()} : {state.error.message}</p>
          <Button onClick={reload}>Réessayer</Button>
        </div>
      )}

      {state.status === "success" &&
        (state.data.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs leading-relaxed text-muted">
            {debouncedQuery || parentId
              ? "Aucun résultat pour ces critères."
              : `Aucune entité enregistrée. Ajoutez-en une ou importez un fichier GeoJSON issu d'une source vérifiée.`}
          </p>
        ) : (
          <>
            <p className="text-xs text-muted">
              {state.data.length} {state.data.length > 1 ? config.plural.toLowerCase() : config.label.toLowerCase()} ·{" "}
              {state.data.filter((area) => !area.has_geometry).length} sans géométrie
            </p>
            <AreaList
              areas={state.data}
              selection={selection}
              onSelect={(area) => select({ level: area.level, id: area.id }, { fit: area.has_geometry })}
              onShowChildren={showChildren}
            />
          </>
        ))}
    </div>
  );
}
