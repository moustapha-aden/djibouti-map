import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

import { AppLogo } from "@/components/ui/AppLogo";
import { IconButton } from "@/components/ui/IconButton";
import { ADMIN_NAV_ITEMS, MAIN_NAV_ITEMS, SETTINGS_NAV_ITEM } from "@/config/navigation";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/cn";
import type { NavItem, SectionId } from "@/types/navigation";

interface SidebarProps {
  activeSection: SectionId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelect: (section: SectionId) => void;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
}

interface NavButtonProps {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onSelect: (section: SectionId) => void;
}

function NavButton({ item: { id, label, icon: Icon }, active, collapsed, onSelect }: NavButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
        "focus-visible:outline-2 focus-visible:outline-accent",
        active ? "bg-accent/15 text-accent" : "text-muted hover:bg-surface-hover hover:text-foreground",
        collapsed && "md:justify-center md:px-0",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className={cn("truncate", collapsed && "md:sr-only")}>{label}</span>
    </button>
  );
}

export function Sidebar({
  activeSection,
  collapsed,
  mobileOpen,
  onSelect,
  onToggleCollapsed,
  onCloseMobile,
}: SidebarProps) {
  const { can } = useAuth();
  const adminItems = ADMIN_NAV_ITEMS.filter((item) => item.permission && can(item.permission));

  return (
    <aside
      aria-label="Navigation principale"
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-surface transition-[transform,width] duration-200",
        "md:static md:z-auto md:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        collapsed ? "md:w-16" : "md:w-60",
      )}
    >
      <div className={cn("flex h-14 items-center gap-3 border-b border-border px-4", collapsed && "md:justify-center md:px-0")}>
        <button
          type="button"
          onClick={() => onSelect("home")}
          aria-label="Accueil"
          title="Accueil"
          className={cn("min-w-0 flex-1 rounded-md text-left focus-visible:outline-2 focus-visible:outline-accent", collapsed && "md:hidden")}
        >
          <AppLogo variant="full" height={38} />
        </button>
        {collapsed && (
          <button type="button" onClick={() => onSelect("home")} aria-label="Accueil" title="Accueil" className="hidden rounded-md md:block">
            <AppLogo height={36} />
          </button>
        )}
        <IconButton label="Fermer le menu" icon={X} onClick={onCloseMobile} className="md:hidden" />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-2">
        {MAIN_NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={item.id === activeSection}
            collapsed={collapsed}
            onSelect={onSelect}
          />
        ))}
        {adminItems.length > 0 && (
          <div className="mt-3 space-y-1 border-t border-border pt-3" role="group" aria-label="Administration">
            {adminItems.map((item) => (
              <NavButton key={item.id} item={item} active={item.id === activeSection} collapsed={collapsed} onSelect={onSelect} />
            ))}
          </div>
        )}
      </nav>

      <div className="space-y-1 border-t border-border p-2">
        <NavButton
          item={SETTINGS_NAV_ITEM}
          active={activeSection === SETTINGS_NAV_ITEM.id}
          collapsed={collapsed}
          onSelect={onSelect}
        />
        <IconButton
          label={collapsed ? "Déployer la barre latérale" : "Réduire la barre latérale"}
          icon={collapsed ? PanelLeftOpen : PanelLeftClose}
          onClick={onToggleCollapsed}
          className={cn("hidden md:inline-flex", collapsed ? "md:mx-auto md:flex" : "ml-1")}
        />
      </div>
    </aside>
  );
}
