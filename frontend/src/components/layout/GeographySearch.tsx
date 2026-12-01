import { LoaderCircle, Search } from "lucide-react";
import { useCallback, useId, useRef, useState, type KeyboardEvent } from "react";

import { GeometryBadge } from "@/components/geography/AreaBadges";
import { GEO_LEVELS } from "@/config/geography";
import { FACILITY_CATEGORIES, UNNAMED_FACILITY } from "@/config/infrastructure";
import { useDismiss } from "@/hooks/useDismiss";
import { useGeography } from "@/hooks/useGeography";
import { useGeographySearch } from "@/hooks/useGeographyData";
import { useFacilitySearch } from "@/hooks/useInfrastructureData";
import { cn } from "@/lib/cn";

interface SearchItem {
  key: string;
  name: string;
  typeLabel: string;
  color: string;
  subtitle: string;
  missingGeometry: boolean;
  choose: () => void;
}

/** Header search across administrative areas and facilities (combobox). */
export function GeographySearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const { select, selectFacility } = useGeography();
  const { state: areas } = useGeographySearch(query);
  const { state: facilities } = useFacilitySearch(query);

  const close = useCallback(() => setOpen(false), []);
  useDismiss(containerRef, open, close);

  const finish = (name: string) => {
    setQuery(name);
    setOpen(false);
  };

  const items: SearchItem[] = [
    ...(areas.status === "success" ? areas.data : []).map((result) => ({
      key: `${result.level}-${result.id}`,
      name: result.name,
      typeLabel: GEO_LEVELS[result.level].label,
      color: GEO_LEVELS[result.level].color,
      subtitle: result.parent_name ?? result.code,
      missingGeometry: !result.has_geometry,
      choose: () => {
        select({ level: result.level, id: result.id }, { fit: result.has_geometry });
        finish(result.name);
      },
    })),
    ...(facilities.status === "success" ? facilities.data : []).map((facility) => ({
      key: `facility-${facility.id}`,
      name: facility.name ?? UNNAMED_FACILITY,
      typeLabel: FACILITY_CATEGORIES[facility.category].label,
      color: FACILITY_CATEGORIES[facility.category].color,
      subtitle: [facility.subcategory, facility.address].filter(Boolean).join(" · "),
      missingGeometry: false,
      choose: () => {
        selectFacility(facility.id);
        finish(facility.name ?? UNNAMED_FACILITY);
      },
    })),
  ];

  const loading = areas.status === "loading" || facilities.status === "loading";
  const failure = areas.status === "error" ? areas.error : facilities.status === "error" ? facilities.error : null;
  const showList = open && query.trim().length >= 2;

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!showList || items.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (index + delta + items.length) % items.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      items[Math.min(activeIndex, items.length - 1)].choose();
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
        placeholder="Rechercher une zone, un équipement…"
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
      {loading && query.trim().length >= 2 && (
        <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted" aria-hidden />
      )}

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Résultats de recherche"
          className="fixed inset-x-2 top-14 z-50 max-h-80 overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-2xl sm:absolute sm:inset-x-0 sm:top-full sm:mt-1"
        >
          {failure && <li className="px-3 py-2 text-xs text-danger">Recherche indisponible : {failure.message}</li>}
          {!loading && !failure && items.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted">Aucun résultat pour « {query.trim()} ».</li>
          )}
          {items.map((item, index) => (
            <li
              key={item.key}
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={item.choose}
              className={cn("cursor-pointer rounded-md px-3 py-2", index === activeIndex && "bg-surface-hover")}
            >
              <span className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden />
                <span className="truncate text-sm">{item.name}</span>
                <span className="ml-auto shrink-0 text-[11px] text-muted">{item.typeLabel}</span>
              </span>
              <span className="mt-0.5 flex items-center gap-2 pl-4.5 text-xs text-muted">
                <span className="truncate">{item.subtitle}</span>
                {item.missingGeometry && <GeometryBadge hasGeometry={false} />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
