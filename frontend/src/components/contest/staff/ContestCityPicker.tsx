"use client";

import { useEffect } from "react";

import { INPUT_CLASS } from "@/components/ui/FormField";
import type { AsyncState } from "@/types/async";
import type { ContestCity } from "@/types/contest";

interface ContestCityPickerProps {
  cities: AsyncState<ContestCity[]>;
  value: number | null;
  onChange: (cityId: number) => void;
}

/** City of the contest worked on; Djibouti-ville is chosen first. */
export function ContestCityPicker({ cities, value, onChange }: ContestCityPickerProps) {
  useEffect(() => {
    if (value !== null || cities.status !== "success" || cities.data.length === 0) return;
    onChange((cities.data.find((city) => city.name === "Djibouti-ville") ?? cities.data[0]).id);
  }, [cities, value, onChange]);

  if (cities.status === "loading") return <p className="text-xs text-muted">Chargement des villes…</p>;
  if (cities.status === "error") {
    return (
      <p role="alert" className="text-xs text-danger">
        {cities.error.message}
      </p>
    );
  }
  if (cities.data.length === 0) {
    return <p className="rounded-md border border-border p-2 text-xs text-muted">Aucune ville du concours n&apos;est encore configurée.</p>;
  }

  return (
    <label className="block space-y-1">
      <span className="block text-xs font-medium text-muted">Ville</span>
      <select value={value ?? ""} onChange={(event) => onChange(Number(event.target.value))} className={INPUT_CLASS}>
        {cities.data.map((city) => (
          <option key={city.id} value={city.id}>
            {city.name}
          </option>
        ))}
      </select>
    </label>
  );
}
