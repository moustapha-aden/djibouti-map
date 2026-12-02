import { Menu, PanelRight } from "lucide-react";

import { AccountMenu } from "@/components/auth/AccountMenu";
import { MapStyleMenu } from "@/components/map/MapStyleMenu";
import { ViewModeToggle } from "@/components/map/ViewModeToggle";
import { IconButton } from "@/components/ui/IconButton";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { APP_NAME } from "@/config/app";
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
}

export function Header({ backend, infoPanelOpen, onOpenMobileNav, onToggleInfoPanel, onNavigate }: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 sm:gap-3 sm:px-4">
      <IconButton label="Ouvrir le menu" icon={Menu} onClick={onOpenMobileNav} className="md:hidden" />
      <h1 className="hidden text-sm font-semibold sm:block md:hidden">{APP_NAME}</h1>

      <GeographySearch />

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <div className="hidden lg:block">
          <BackendStatusIndicator backend={backend} />
        </div>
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
