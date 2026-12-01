import { ChevronRight } from "lucide-react";

import { GEO_LEVELS } from "@/config/geography";
import { cn } from "@/lib/cn";
import type { AdministrativeArea, AreaSelection } from "@/types/geography";

import { DataStatusBadge, GeometryBadge } from "./AreaBadges";

interface AreaListProps {
  areas: AdministrativeArea[];
  selection: AreaSelection | null;
  onSelect: (area: AdministrativeArea) => void;
  onShowChildren: (area: AdministrativeArea) => void;
}

export function AreaList({ areas, selection, onSelect, onShowChildren }: AreaListProps) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {areas.map((area) => {
        const config = GEO_LEVELS[area.level];
        const selected = selection?.level === area.level && selection.id === area.id;
        const childConfig = config.child ? GEO_LEVELS[config.child] : null;

        return (
          <li key={area.id} className={cn("transition-colors", selected && "bg-accent/10")}>
            <button
              type="button"
              onClick={() => onSelect(area)}
              aria-current={selected ? "true" : undefined}
              className="w-full px-3 pb-1 pt-2.5 text-left hover:bg-surface-hover"
            >
              <span className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: config.color }} aria-hidden />
                <span className="truncate text-sm font-medium">{area.name}</span>
                <span className="ml-auto shrink-0 font-mono text-[11px] text-muted">{area.code}</span>
              </span>
              {area.parent && <span className="mt-0.5 block truncate pl-4.5 text-xs text-muted">{area.parent.name}</span>}
            </button>
            <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5 pl-7.5">
              <DataStatusBadge status={area.data_status} />
              <GeometryBadge hasGeometry={area.has_geometry} />
              {childConfig && (
                <button
                  type="button"
                  onClick={() => onShowChildren(area)}
                  className="ml-auto inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs text-accent hover:bg-accent/10"
                >
                  {area.children_count ?? 0} {childConfig.plural.toLowerCase()}
                  <ChevronRight className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
