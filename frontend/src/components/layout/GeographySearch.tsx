import { LoaderCircle, Search } from "lucide-react";
import { useCallback, useId, useRef, useState, type KeyboardEvent } from "react";

import { GeometryBadge } from "@/components/geography/AreaBadges";
import { GEO_LEVELS } from "@/config/geography";
import { useDismiss } from "@/hooks/useDismiss";
import { useGeography } from "@/hooks/useGeography";
import { useGeographySearch } from "@/hooks/useGeographyData";
import { cn } from "@/lib/cn";
import type { SearchResult } from "@/types/geography";

/** Header search across regions, districts and neighborhoods (combobox). */
export function GeographySearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const { select } = useGeography();
  const { state } = useGeographySearch(query);

  const close = useCallback(() => setOpen(false), []);
  useDismiss(containerRef, open, close);

  const results = state.status === "success" ? state.data : [];
  const showList = open && query.trim().length >= 2;

  const choose = (result: SearchResult) => {
    select({ level: result.level, id: result.id }, { fit: result.has_geometry });
    setQuery(result.name);
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!showList || results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + delta + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(results[Math.min(activeIndex, results.length - 1)]);
    }
  };

  return (
    <div ref={containerRef} className="relative min-w-0 max-w-md flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label="Recherche géographique"
        placeholder="Rechercher une région, un district, un quartier…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className="h-9 w-full rounded-md border border-border bg-canvas pl-9 pr-8 text-sm placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {state.status === "loading" && query.trim().length >= 2 && (
        <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" aria-hidden />
      )}

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Résultats de recherche"
          className="fixed inset-x-2 top-14 z-50 max-h-80 overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-2xl sm:absolute sm:inset-x-0 sm:top-full sm:mt-1"
        >
          {state.status === "error" && <li className="px-3 py-2 text-xs text-danger">Recherche indisponible : {state.error.message}</li>}
          {state.status === "success" && results.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted">Aucune zone ne correspond à « {query.trim()} ».</li>
          )}
          {results.map((result, index) => {
            const config = GEO_LEVELS[result.level];
            return (
              <li
                key={`${result.level}-${result.id}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(result)}
                className={cn("cursor-pointer rounded-md px-3 py-2", index === activeIndex && "bg-surface-hover")}
              >
                <span className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: config.color }} aria-hidden />
                  <span className="truncate text-sm">{result.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted">{config.label}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-2 pl-4.5 text-xs text-muted">
                  <span className="truncate">{result.parent_name ?? result.code}</span>
                  {!result.has_geometry && <GeometryBadge hasGeometry={false} />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
