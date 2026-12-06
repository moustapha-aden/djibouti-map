"use client";

import { useState } from "react";

import { INPUT_CLASS } from "@/components/ui/FormField";
import { DEFAULT_AREA_CODE, GEO_LEVELS } from "@/config/geography";
import { FACILITY_CATEGORIES, FACILITY_CATEGORY_IDS } from "@/config/infrastructure";
import { useGeography } from "@/hooks/useGeography";
import { useAreaList } from "@/hooks/useGeographyData";
import { useFacilitySummary } from "@/hooks/useInfrastructureData";
import { useMap, useMapController } from "@/hooks/useMap";
import { cn } from "@/lib/cn";
import type { GeoLevel } from "@/types/geography";

/** One place select (region, commune or neighbourhood), limited to the chosen parent. */
function PlaceSelect({
  level,
  parentId,
  value,
  onChange,
}: {
  level: GeoLevel;
  parentId: number | null;
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const config = GEO_LEVELS[level];
  const waitsForParent = config.parent !== null && parentId === null;
  const { state } = useAreaList(level, { q: "", parentId });
  const areas = state.status === "success" && !waitsForParent ? state.data : [];

  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted">{config.label}</span>
      <select
        value={value ?? ""}
        disabled={waitsForParent || areas.length === 0}
        onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
        className={INPUT_CLASS.replace("py-1.5 text-sm", "py-2 text-base md:py-1.5 md:text-sm")}
      >
        <option value="">{waitsForParent ? "—" : state.status === "loading" ? "Chargement…" : `Toutes les ${config.plural.toLowerCase()}`}</option>
        {areas.map((area) => (
          <option key={area.id} value={area.id}>
            {area.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Toggle({ label, color, checked, onChange }: { label: string; color?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-surface-hover">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-(--color-accent)" />
      {color && <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} aria-hidden />}
      <span className="flex-1">{label}</span>
    </label>
  );
}

/**
 * Visitor panel (no account): find a place and choose what the map shows.
 * Read only: no editing control and no technical data-quality wording.
 */
export function PublicFilterPanel() {
  const { select } = useGeography();
  const { settings } = useMap();
  const { updateSettings } = useMapController();
  const { state: facilitySummary } = useFacilitySummary();
  const { state: regions } = useAreaList("region", { q: "", parentId: null });
  const [chosenRegionId, setRegionId] = useState<number | null | undefined>(undefined);
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [neighborhoodId, setNeighborhoodId] = useState<number | null>(null);

  // Djibouti is pre-selected until the visitor chooses another region (or all).
  const defaultRegionId =
    regions.status === "success" ? (regions.data.find((area) => area.code === DEFAULT_AREA_CODE.region)?.id ?? null) : null;
  const regionId = chosenRegionId !== undefined ? chosenRegionId : defaultRegionId;

  /** Shows the chosen place on the map (most precise level chosen). */
  const goTo = (level: GeoLevel, id: number | null, fallback: { level: GeoLevel; id: number | null }) => {
    const target = id !== null ? { level, id } : fallback.id !== null ? { level: fallback.level, id: fallback.id } : null;
    if (target) select(target as { level: GeoLevel; id: number }, { fit: true });
  };

  const facilitiesOn = settings.facilities.visible;

  return (
    <div className="space-y-5">
      <section className="space-y-2" aria-label="Lieu">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Lieu</h3>
        <PlaceSelect
          level="region"
          parentId={null}
          value={regionId ?? null}
          onChange={(id) => {
            setRegionId(id);
            setDistrictId(null);
            setNeighborhoodId(null);
            goTo("region", id, { level: "region", id: null });
          }}
        />
        <PlaceSelect
          level="district"
          parentId={regionId ?? null}
          value={districtId}
          onChange={(id) => {
            setDistrictId(id);
            setNeighborhoodId(null);
            goTo("district", id, { level: "region", id: regionId ?? null });
          }}
        />
        <PlaceSelect
          level="neighborhood"
          parentId={districtId}
          value={neighborhoodId}
          onChange={(id) => {
            setNeighborhoodId(id);
            goTo("neighborhood", id, { level: "district", id: districtId });
          }}
        />
      </section>

      <section className="space-y-1" aria-label="Afficher sur la carte">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Afficher sur la carte</h3>
        {(["region", "district", "neighborhood"] as const).map((level) => (
          <Toggle
            key={level}
            label={GEO_LEVELS[level].plural}
            color={GEO_LEVELS[level].color}
            checked={settings.geoLayers[level]}
            onChange={(checked) => updateSettings({ geoLayers: { ...settings.geoLayers, [level]: checked } })}
          />
        ))}
        <Toggle label="Équipements" checked={facilitiesOn} onChange={(visible) => updateSettings({ facilities: { ...settings.facilities, visible } })} />
        <Toggle label="Rues et adresses" checked={settings.addressing} onChange={(addressing) => updateSettings({ addressing })} />
      </section>

      {facilitiesOn && (
        <section className="space-y-2" aria-label="Types d'équipements">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Types d&apos;équipements</h3>
          <div className="flex flex-wrap gap-1.5">
            {FACILITY_CATEGORY_IDS.map((id) => {
              const { label, color, icon: Icon } = FACILITY_CATEGORIES[id];
              const active = settings.facilities.categories[id];
              const count = facilitySummary.status === "success" ? facilitySummary.data.by_category[id] : null;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateSettings({
                      facilities: { ...settings.facilities, categories: { ...settings.facilities.categories, [id]: !active } },
                    })
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    active ? "border-transparent text-white" : "border-border text-muted hover:bg-surface-hover",
                  )}
                  style={active ? { backgroundColor: color } : undefined}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                  {count !== null && <span className="opacity-80">{count}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
