import { Menu, PanelRight, SlidersHorizontal } from "lucide-react";

import { AccountMenu } from "@/components/auth/AccountMenu";
import { MapStyleMenu } from "@/components/map/MapStyleMenu";
import { ViewModeToggle } from "@/components/map/ViewModeToggle";
import { AppLogo } from "@/components/ui/AppLogo";
import { IconButton } from "@/components/ui/IconButton";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { APP_NAME } from "@/config/app";
import { cn } from "@/lib/cn";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";
import type { SectionId } from "@/types/navigation";

import { BackendStatusIndicator } from "./BackendStatusIndicator";
import { GeographySearch } from "./GeographySearch";

interface HeaderProps {
  backend: AsyncState<BackendStatus>;
  infoPanelOpen: boolean;
  onOpenMobileNav: () => void;
  onToggleInfoPanel: () => void;
  onNavigate: (section: SectionId) => void;
  /** Visitor (no account): no navigation menu, a "Filtres" button instead. */
  visitor?: { filtersOpen: boolean; onToggleFilters: () => void };
}

export function Header({ backend, infoPanelOpen, onOpenMobileNav, onToggleInfoPanel, onNavigate, visitor }: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 sm:gap-3 sm:px-4">
      {visitor ? (
        <h1 className="flex shrink-0 items-center">
          {/* Full reload of the home page: initial map view, filters reset. */}
          <button
            type="button"
            onClick={() => window.location.assign(window.location.origin)}
            title="Accueil"
            className="flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-accent"
          >
            <AppLogo height={34} className="sm:hidden" />
            <span className="hidden sm:inline-flex">
              <AppLogo variant="full" height={36} />
            </span>
            <span className="sr-only">{APP_NAME} — accueil</span>
          </button>
        </h1>
      ) : (
        <>
          <IconButton label="Ouvrir le menu" icon={Menu} onClick={onOpenMobileNav} className="md:hidden" />
          <h1 className="hidden items-center sm:flex md:hidden">
            <button type="button" onClick={() => onNavigate("home")} title="Accueil" className="flex items-center rounded-md">
              <AppLogo variant="full" height={34} />
              <span className="sr-only">{APP_NAME} — accueil</span>
            </button>
          </h1>
        </>
      )}

      {visitor && (
        <button
          type="button"
          onClick={visitor.onToggleFilters}
          aria-pressed={visitor.filtersOpen}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors",
            visitor.filtersOpen ? "border-accent bg-accent/15 text-accent" : "border-border text-foreground hover:bg-surface-hover",
          )}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          <span className="max-sm:sr-only">Filtres</span>
        </button>
      )}

      <GeographySearch />

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        {!visitor && (
          <div className="hidden lg:block">
            <BackendStatusIndicator backend={backend} />
          </div>
        )}
        <ViewModeToggle />
        <MapStyleMenu />
        <ThemeToggle />
        <IconButton
          label="Panneau d'informations"
          icon={PanelRight}
          active={infoPanelOpen}
          aria-pressed={infoPanelOpen}
          onClick={onToggleInfoPanel}
        />
        <AccountMenu onNavigate={onNavigate} />
      </div>
    </header>
  );
}
