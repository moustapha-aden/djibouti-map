"use client";

import { useEffect, useState } from "react";

import { SelectionPanel } from "@/components/geography/SelectionPanel";
import { MapProvider } from "@/components/map/MapProvider";
import { MapStatusBar } from "@/components/map/MapStatusBar";
import { MapToolbar } from "@/components/map/MapToolbar";
import { MapViewport } from "@/components/map/MapViewport";
import { useBackendStatus } from "@/hooks/useBackendStatus";
import { useDatasetAvailability } from "@/hooks/useDatasetAvailability";
import { cn } from "@/lib/cn";
import type { SectionId } from "@/types/navigation";

import { Header } from "./Header";
import { SectionPanel } from "./SectionPanel";
import { Sidebar } from "./Sidebar";

/** Floating sheet on mobile, docked column from the md breakpoint. */
const PANEL_CLASSES =
  "absolute z-20 flex flex-col border-border bg-surface shadow-xl md:static md:z-auto md:w-80 md:shrink-0 md:shadow-none";

const DESKTOP_QUERY = "(min-width: 768px)";

/** "auto": open on desktop, closed on mobile (resolved in CSS to avoid hydration mismatches). */
type InfoPanelMode = "auto" | "open" | "closed";

export function AppShell() {
  const [activeSection, setActiveSection] = useState<SectionId>("explore");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [infoPanelMode, setInfoPanelMode] = useState<InfoPanelMode>("auto");

  const { state: backend, reload: reloadBackend } = useBackendStatus();
  const { state: datasets } = useDatasetAvailability();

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
    <MapProvider>
      <div className="flex h-dvh overflow-hidden bg-canvas text-foreground">
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/60 md:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden
          />
        )}

        <Sidebar
          activeSection={activeSection}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileNavOpen}
          onSelect={selectSection}
          onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <Header
            backend={backend}
            infoPanelOpen={infoPanelMode !== "closed"}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onToggleInfoPanel={toggleInfoPanel}
          />

          <main className="relative flex min-h-0 flex-1">
            {activeSection !== "explore" && (
              <aside aria-label="Panneau de section" className={cn(PANEL_CLASSES, "inset-0 md:border-r")}>
                <SectionPanel
                  section={activeSection}
                  backend={backend}
                  datasets={datasets}
                  onReloadBackend={reloadBackend}
                  onClose={() => setActiveSection("explore")}
                />
              </aside>
            )}

            <div className="relative min-w-0 flex-1">
              <MapViewport />
              <MapStatusBar />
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
  );
}
