import type { LucideIcon } from "lucide-react";

import type { UserPermissions } from "./auth";

export type SectionId =
  | "home"
  | "explore"
  | "regions"
  | "districts"
  | "neighborhoods"
  | "infrastructure"
  | "layers"
  | "settings"
  | "account"
  | "users"
  | "activity"
  | "addressing";

export interface NavItem {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  /** Permission required to see the item (the API enforces it in any case). */
  permission?: keyof UserPermissions;
}
