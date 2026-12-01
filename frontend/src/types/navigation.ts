import type { LucideIcon } from "lucide-react";

export type SectionId =
  | "home"
  | "explore"
  | "regions"
  | "districts"
  | "neighborhoods"
  | "infrastructure"
  | "layers"
  | "settings";

export interface NavItem {
  id: SectionId;
  label: string;
  icon: LucideIcon;
}
