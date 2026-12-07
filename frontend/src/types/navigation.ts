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
  | "addressing"
  | "contest-territory"
  | "contest-reference"
  | "contest-consents"
  | "contest-moderation"
  | "contest-jury"
  | "contest-judging"
  | "contest-library"
  | "contest-participants"
  | "contest-settings"
  | "contest-dashboard";

export interface NavItem {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  /** Permission required to see the item (the API enforces it in any case). */
  permission?: keyof UserPermissions;
}
