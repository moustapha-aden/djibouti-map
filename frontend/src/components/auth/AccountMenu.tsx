import { LogOut, Smartphone, UserRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";

import { ACCOUNT_NAV_ITEM, ADMIN_NAV_ITEMS } from "@/config/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useDismiss } from "@/hooks/useDismiss";
import { cn } from "@/lib/cn";
import type { SectionId } from "@/types/navigation";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/**
 * Account menu, shown only to signed-in users. Visitors see no login control on the
 * map: staff sign in on the dedicated /login page.
 */
export function AccountMenu({ onNavigate }: { onNavigate: (section: SectionId) => void }) {
  const { user, logout, can } = useAuth();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(containerRef, open, close);

  if (!user) return null;

  const go = (section: SectionId) => {
    setOpen(false);
    onNavigate(section);
  };

  const handleLogout = async () => {
    setLeaving(true);
    try {
      await logout();
    } finally {
      setLeaving(false);
      setOpen(false);
    }
  };

  const menuItems = [ACCOUNT_NAV_ITEM, ...ADMIN_NAV_ITEMS.filter((item) => item.permission && can(item.permission))];
  const itemClass = "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-muted hover:bg-surface-hover hover:text-foreground";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Compte : ${user.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex size-9 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
          open ? "border-accent bg-accent/15 text-accent" : "border-border bg-surface-hover text-foreground hover:border-accent/60",
        )}
      >
        {initials(user.name) || <UserRound className="size-4" aria-hidden />}
      </button>

      {open && (
        <div role="menu" aria-label="Menu du compte" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-lg border border-border bg-surface p-1 shadow-2xl">
          <div className="border-b border-border px-3 py-2">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email ?? user.phone}</p>
            <p className="mt-1 text-[11px] font-medium text-accent">{user.role_label}</p>
          </div>
          {menuItems.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="menuitem" onClick={() => go(id)} className={itemClass}>
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
          {can("collect_addresses") && (
            <Link role="menuitem" href="/terrain" className={itemClass}>
              <Smartphone className="size-4" aria-hidden />
              Saisie hors connexion
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={leaving}
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-danger/10 disabled:opacity-50"
          >
            <LogOut className="size-4" aria-hidden />
            {leaving ? "Déconnexion…" : "Se déconnecter"}
          </button>
        </div>
      )}
    </div>
  );
}
