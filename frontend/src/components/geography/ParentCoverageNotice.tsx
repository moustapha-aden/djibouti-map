import { CircleAlert } from "lucide-react";

import { GEO_LEVELS } from "@/config/geography";
import type { AreaDetails } from "@/types/geography";

/** Below this share, the area is considered to extend beyond its parent (small offsets tolerated). */
const COVERAGE_TOLERANCE = 0.99;

/** Warns when a district / neighborhood lies partly outside its parent (spatial consistency check). */
export function ParentCoverageNotice({ area }: { area: AreaDetails }) {
  const coverage = area.parent_coverage;
  if (coverage === undefined || coverage === null || coverage >= COVERAGE_TOLERANCE || !area.parent) return null;

  const parentLabel = GEO_LEVELS[area.parent.level].label.toLowerCase();
  const possessive = area.parent.level === "region" ? `sa ${parentLabel}` : `son ${parentLabel}`;
  const outside = Math.round((1 - coverage) * 100);

  return (
    <div role="status" className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
      <p className="flex items-center gap-2 font-medium text-warning">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        Incohérence spatiale
      </p>
      <p className="mt-2 text-muted">
        {outside} % de la surface déborde de {possessive} « {area.parent.name} ».
        Vérifiez les deux géométries ou le rattachement.
      </p>
    </div>
  );
}
