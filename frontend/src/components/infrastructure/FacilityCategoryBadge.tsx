import { FACILITY_CATEGORIES } from "@/config/infrastructure";
import type { FacilityCategory } from "@/types/infrastructure";

export function FacilityCategoryBadge({ category }: { category: FacilityCategory }) {
  const { label, color, icon: Icon } = FACILITY_CATEGORIES[category];

  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ backgroundColor: `${color}26`, color }}
    >
      <Icon className="size-3" aria-hidden />
      {label}
    </span>
  );
}
