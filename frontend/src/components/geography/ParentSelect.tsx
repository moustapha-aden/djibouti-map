import { useEffect } from "react";

import { INPUT_CLASS } from "@/components/ui/FormField";
import { DEFAULT_AREA_CODE, GEO_LEVELS } from "@/config/geography";
import { useAreaList } from "@/hooks/useGeographyData";
import type { GeoLevel } from "@/types/geography";

interface ParentSelectProps {
  /** Level whose areas are listed (the parent level). */
  level: GeoLevel;
  /** `undefined` = not chosen yet: the default area (Djibouti) is picked once the list is loaded. */
  value: number | null | undefined;
  onChange: (id: number | null) => void;
  /** Label of the empty option; when absent, a choice is required. */
  emptyLabel?: string;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-label"?: string;
}

export function ParentSelect({ level, value, onChange, emptyLabel, ...control }: ParentSelectProps) {
  const { state } = useAreaList(level, { q: "", parentId: null });
  const config = GEO_LEVELS[level];

  useEffect(() => {
    if (value !== undefined || state.status !== "success") return;
    const preferred = state.data.find((area) => area.code === DEFAULT_AREA_CODE[level]);
    onChange(preferred?.id ?? null);
  }, [value, state, level, onChange]);

  return (
    <select
      {...control}
      className={INPUT_CLASS}
      value={value ?? ""}
      disabled={state.status !== "success"}
      onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
    >
      <option value="">
        {state.status === "loading"
          ? "Chargement…"
          : state.status === "error"
            ? `${config.plural} indisponibles`
            : (emptyLabel ?? `${config.label} — sélectionner…`)}
      </option>
      {state.status === "success" &&
        state.data.map((area) => (
          <option key={area.id} value={area.id}>
            {area.name} ({area.code})
          </option>
        ))}
    </select>
  );
}
