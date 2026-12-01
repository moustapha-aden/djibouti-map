import { Menu, PanelRight, Search } from "lucide-react";

import { MapStyleMenu } from "@/components/map/MapStyleMenu";
import { ViewModeToggle } from "@/components/map/ViewModeToggle";
import { IconButton } from "@/components/ui/IconButton";
import { APP_NAME } from "@/config/app";
import type { BackendStatus } from "@/types/api";
import type { AsyncState } from "@/types/async";

import { BackendStatusIndicator } from "./BackendStatusIndicator";

interface HeaderProps {
  backend: AsyncState<BackendStatus>;
  infoPanelOpen: boolean;
  onOpenMobileNav: () => void;
  onToggleInfoPanel: () => void;
}

export function Header({ backend, infoPanelOpen, onOpenMobileNav, onToggleInfoPanel }: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 sm:gap-3 sm:px-4">
      <IconButton label="Ouvrir le menu" icon={Menu} onClick={onOpenMobileNav} className="md:hidden" />
      <h1 className="hidden text-sm font-semibold sm:block md:hidden">{APP_NAME}</h1>

      <div className="relative min-w-0 max-w-md flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          disabled
          placeholder="Rechercher une région, un district, un quartier…"
          aria-label="Recherche géographique"
          title="La recherche sera disponible une fois les données géographiques intégrées"
          className="h-9 w-full rounded-md border border-border bg-canvas pl-9 pr-3 text-sm placeholder:text-muted disabled:cursor-not-allowed"
        />
      </div>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <div className="hidden lg:block">
          <BackendStatusIndicator backend={backend} />
        </div>
        <ViewModeToggle />
        <MapStyleMenu />
        <IconButton
          label="Panneau d'informations"
          icon={PanelRight}
          active={infoPanelOpen}
          aria-pressed={infoPanelOpen}
          onClick={onToggleInfoPanel}
        />
      </div>
    </header>
  );
}
