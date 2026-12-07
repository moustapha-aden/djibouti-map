import {
  BarChart3,
  Building2,
  ClipboardCheck,
  Compass,
  Gauge,
  Images,
  Hospital,
  House,
  Layers,
  LayoutGrid,
  Map as MapIcon,
  MapPinned,
  School,
  ScrollText,
  ShieldCheck,
  Signpost,
  Star,
  Settings,
  SlidersHorizontal,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";

import type { GeoLevel } from "@/types/geography";
import type { NavItem, SectionId } from "@/types/navigation";

export const MAIN_NAV_ITEMS: readonly NavItem[] = [
  { id: "home", label: "Accueil", icon: House },
  { id: "explore", label: "Explorer la carte", icon: Compass },
  { id: "regions", label: "Régions", icon: MapIcon },
  { id: "districts", label: "Communes", icon: LayoutGrid },
  { id: "neighborhoods", label: "Quartiers", icon: Building2 },
  { id: "infrastructure", label: "Infrastructures", icon: Hospital },
  { id: "layers", label: "Couches cartographiques", icon: Layers },
];

export const SETTINGS_NAV_ITEM: NavItem = { id: "settings", label: "Paramètres", icon: Settings };

/** Personal account (reached from the account menu). */
export const ACCOUNT_NAV_ITEM: NavItem = { id: "account", label: "Mon compte", icon: UserRound };

/** Staff sections (addressing, contest, administration), shown only to users holding the permission. */
export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { id: "addressing", label: "Adressage", icon: Signpost, permission: "collect_addresses" },
  { id: "contest-dashboard", label: "Concours : tableau de bord", icon: BarChart3, permission: "contest_monitor" },
  { id: "contest-territory", label: "Concours : communes et zones", icon: MapPinned, permission: "contest_map" },
  { id: "contest-reference", label: "Concours : villes et écoles", icon: School, permission: "contest_administer" },
  { id: "contest-moderation", label: "Concours : modération", icon: ClipboardCheck, permission: "contest_moderate" },
  { id: "contest-jury", label: "Concours : jury", icon: Star, permission: "contest_judge" },
  { id: "contest-judging", label: "Concours : notation et classement", icon: Gauge, permission: "contest_administer" },
  { id: "contest-library", label: "Concours : photothèque", icon: Images, permission: "contest_administer" },
  { id: "contest-participants", label: "Concours : participants et équipes", icon: UsersRound, permission: "contest_administer" },
  { id: "contest-settings", label: "Concours : paramètres", icon: SlidersHorizontal, permission: "contest_administer" },
  { id: "contest-consents", label: "Concours : autorisations parentales", icon: ShieldCheck, permission: "contest_refer" },
  { id: "users", label: "Utilisateurs", icon: Users, permission: "manage_users" },
  { id: "activity", label: "Journal d'activité", icon: ScrollText, permission: "view_audit_logs" },
];

/** Sections that display a geographic level. */
export const SECTION_GEO_LEVEL: Partial<Record<SectionId, GeoLevel>> = {
  regions: "region",
  districts: "district",
  neighborhoods: "neighborhood",
};

export function getNavItem(id: SectionId): NavItem {
  return [...MAIN_NAV_ITEMS, SETTINGS_NAV_ITEM, ACCOUNT_NAV_ITEM, ...ADMIN_NAV_ITEMS].find((item) => item.id === id) ?? SETTINGS_NAV_ITEM;
}
