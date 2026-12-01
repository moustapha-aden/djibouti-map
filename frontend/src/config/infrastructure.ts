import {
  Bus,
  Church,
  Droplets,
  GraduationCap,
  HeartPulse,
  Landmark,
  Shield,
  Trophy,
  type LucideIcon,
} from "lucide-react";

import type { FacilityCategory } from "@/types/infrastructure";

export interface FacilityCategoryConfig {
  id: FacilityCategory;
  label: string;
  /** Map and legend colour. */
  color: string;
  icon: LucideIcon;
}

export const FACILITY_CATEGORIES: Record<FacilityCategory, FacilityCategoryConfig> = {
  education: { id: "education", label: "Éducation", color: "#3b82f6", icon: GraduationCap },
  health: { id: "health", label: "Santé", color: "#ef4444", icon: HeartPulse },
  administration: { id: "administration", label: "Administration", color: "#8b5cf6", icon: Landmark },
  security: { id: "security", label: "Sécurité", color: "#0ea5e9", icon: Shield },
  worship: { id: "worship", label: "Lieux de culte", color: "#14b8a6", icon: Church },
  transport: { id: "transport", label: "Transport", color: "#f59e0b", icon: Bus },
  utilities: { id: "utilities", label: "Eau et énergie", color: "#06b6d4", icon: Droplets },
  sport_culture: { id: "sport_culture", label: "Sport et culture", color: "#84cc16", icon: Trophy },
};

export const FACILITY_CATEGORY_IDS = Object.keys(FACILITY_CATEGORIES) as FacilityCategory[];

/** Label of a facility without a name in its source. */
export const UNNAMED_FACILITY = "Sans nom dans la source";
