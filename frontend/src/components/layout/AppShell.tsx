"use client";

import { useCallback, useEffect, useState } from "react";

import { GeographyMapBridge } from "@/components/geography/GeographyMapBridge";
import { GeographyProvider } from "@/components/geography/GeographyProvider";
import { SelectionPanel } from "@/components/geography/SelectionPanel";
import { MapProvider } from "@/components/map/MapProvider";
import { ImageryInfoBadge } from "@/components/map/ImageryInfoBadge";
import { MapStatusBar } from "@/components/map/MapStatusBar";
import { MapToolbar } from "@/components/map/MapToolbar";
import { MapViewport } from "@/components/map/MapViewport";
import { useBackendStatus } from "@/hooks/useBackendStatus";
import { PublicFilterPanel } from "@/components/public/PublicFilterPanel";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/cn";
import type { SectionId } from "@/types/navigation";

import { Header } from "./Header";
import { PANEL_CLASSES } from "./panelClasses";
import { SectionAside } from "./SectionAside";
import { SectionPanel } from "./SectionPanel";
import { Sidebar } from "./Sidebar";

const DESKTOP_QUERY = "(min-width: 768px)";

/** "auto": open on desktop, closed on mobile (resolved in CSS to avoid hydration mismatches). */
type InfoPanelMode = "auto" | "open" | "closed";

export function AppShell() {
  const [activeSection, setActiveSection] = useState<SectionId>("explore");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [infoPanelMode, setInfoPanelMode] = useState<InfoPanelMode>("auto");

  const { state: backend, reload: reloadBackend } = useBackendStatus();
  // Visitors (no account, or session not checked yet): no navigation, only the public filters.
  const visitor = !useAuth().user;
  /** Visitor filters: "auto" = open on desktop, closed on mobile (resolved in CSS). */
  const [filtersMode, setFiltersMode] = useState<InfoPanelMode>("auto");

  /** A selected area is shown in the information panel; on mobile the map is brought back to the front. */
  const handleAreaSelected = useCallback(() => {
    setInfoPanelMode("open");
    if (!window.matchMedia(DESKTOP_QUERY).matches) {
      setActiveSection("explore");
      setFiltersMode("closed");
    }
  }, []);

  const toggleFilters = () => {
    setFiltersMode((mode) => {
      const visible = mode === "open" || (mode === "auto" && window.matchMedia(DESKTOP_QUERY).matches);
      return visible ? "closed" : "open";
    });
  };

  const handleNavigate = useCallback((section: SectionId) => {
    setActiveSection(section);
    setMobileNavOpen(false);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavOpen]);

  const selectSection = (section: SectionId) => {
    setActiveSection(section);
    setMobileNavOpen(false);
  };

  const toggleInfoPanel = () => {
    setInfoPanelMode((mode) => {
      const visible = mode === "open" || (mode === "auto" && window.matchMedia(DESKTOP_QUERY).matches);
      return visible ? "closed" : "open";
    });
  };

  return (
    <GeographyProvider onSelect={handleAreaSelected} onNavigate={handleNavigate}>
      <MapProvider>
        <div className="flex h-dvh overflow-hidden bg-canvas text-foreground">
          {mobileNavOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/60 md:hidden"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden
            />
          )}

          {!visitor && (
            <Sidebar
              activeSection={activeSection}
              collapsed={sidebarCollapsed}
              mobileOpen={mobileNavOpen}
              onSelect={selectSection}
              onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
              onCloseMobile={() => setMobileNavOpen(false)}
            />
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            <Header
              backend={backend}
              infoPanelOpen={infoPanelMode !== "closed"}
              onOpenMobileNav={() => setMobileNavOpen(true)}
              onToggleInfoPanel={toggleInfoPanel}
              onNavigate={selectSection}
              visitor={visitor ? { filtersOpen: filtersMode !== "closed", onToggleFilters: toggleFilters } : undefined}
            />

            <main className="relative flex min-h-0 flex-1">
              {/* Kept mounted when closed, so the chosen place and filters are not lost. */}
              {visitor && (
                <SectionAside sheet className={cn(filtersMode === "closed" ? "hidden" : filtersMode === "auto" && "max-md:hidden")}>
                  <PanelHeader title="Filtres" onClose={() => setFiltersMode("closed")} />
                  <div className="flex-1 overflow-y-auto p-4">
                    <PublicFilterPanel />
                  </div>
                </SectionAside>
              )}

              {!visitor && activeSection !== "explore" && (
                <SectionAside sheet={activeSection === "addressing" || activeSection === "contest-territory"} wide={activeSection === "contest-moderation" || activeSection === "contest-jury" || activeSection === "contest-library" || activeSection === "contest-judging" || activeSection === "contest-dashboard"}>
                  <SectionPanel
                    section={activeSection}
                    backend={backend}
                    onReloadBackend={reloadBackend}
                    onClose={() => setActiveSection("explore")}
                  />
                </SectionAside>
              )}

              <div className="relative min-w-0 flex-1">
                <MapViewport />
                <GeographyMapBridge />
                <MapStatusBar />
                <ImageryInfoBadge />
                <MapToolbar />
              </div>

              {infoPanelMode !== "closed" && (
                <aside
                  aria-label="Informations de la zone"
                  className={cn(
                    PANEL_CLASSES,
                    "inset-x-0 bottom-0 max-h-[60%] rounded-t-xl border-t md:max-h-none md:rounded-none md:border-l md:border-t-0",
                    infoPanelMode === "auto" && "max-md:hidden",
                  )}
                >
                  <SelectionPanel onClose={() => setInfoPanelMode("closed")} />
                </aside>
              )}
            </main>
          </div>
        </div>
      </MapProvider>
    </GeographyProvider>
  );
}
