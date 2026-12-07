"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";

import { GeographyMapBridge } from "@/components/geography/GeographyMapBridge";
import { GeographyProvider } from "@/components/geography/GeographyProvider";
import { GeographySearch } from "@/components/layout/GeographySearch";
import { ImageryInfoBadge } from "@/components/map/ImageryInfoBadge";
import { MapProvider } from "@/components/map/MapProvider";
import { MapStatusBar } from "@/components/map/MapStatusBar";
import { MapStyleMenu } from "@/components/map/MapStyleMenu";
import { MapToolbar } from "@/components/map/MapToolbar";
import { MapViewport } from "@/components/map/MapViewport";
import { ViewModeToggle } from "@/components/map/ViewModeToggle";
import { PublicFilterPanel } from "@/components/public/PublicFilterPanel";
import { useParticipantCommuneLayers } from "@/hooks/useParticipantCommuneLayers";
import { cn } from "@/lib/cn";
import type { ContestCommuneCollection } from "@/types/contest";

interface CommuneMapExplorerProps {
  communes: ContestCommuneCollection;
  selectedId: number | null;
  reservedId: number | null;
  onSelect: (communeId: number) => void;
}

function CommuneLayer(props: CommuneMapExplorerProps) {
  useParticipantCommuneLayers(props.communes, props.selectedId, props.reservedId, props.onSelect);
  return null;
}

/**
 * The map of the site (same base maps, 2D/3D view, search, public filters, toolbar and
 * attributions) with the open communes of the participant's city on top, to choose one.
 */
export function CommuneMapExplorer(props: CommuneMapExplorerProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <GeographyProvider>
      <MapProvider>
        <div className="flex h-full flex-col overflow-hidden rounded-xl border border-heritage-sand bg-canvas text-foreground shadow-sm">
          <div className="flex items-center gap-2 border-b border-border bg-surface px-2 py-1.5">
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-pressed={filtersOpen}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors",
                filtersOpen ? "border-accent bg-accent/15 text-accent" : "border-border text-foreground hover:bg-surface-hover",
              )}
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              <span className="max-sm:sr-only">Filtres</span>
            </button>
            <GeographySearch />
            <div className="ml-auto flex items-center gap-1">
              <ViewModeToggle />
              <MapStyleMenu />
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1">
            {filtersOpen && (
              <aside aria-label="Filtres" className="absolute inset-y-0 left-0 z-20 flex w-72 max-w-[85%] flex-col border-r border-border bg-surface shadow-lg">
                <div className="flex items-center justify-between border-b border-border px-3 py-2">
                  <span className="text-sm font-semibold">Filtres</span>
                  <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Fermer les filtres" className="rounded p-1 text-muted hover:text-foreground">
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  <PublicFilterPanel />
                </div>
              </aside>
            )}
            <div className="relative min-w-0 flex-1">
              <MapViewport />
              <GeographyMapBridge />
              <MapStatusBar />
              <ImageryInfoBadge />
              <MapToolbar />
              <CommuneLayer {...props} />
            </div>
          </div>
        </div>
      </MapProvider>
    </GeographyProvider>
  );
}
