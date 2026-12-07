"use client";

import { AlertTriangle, Download, Medal, RefreshCw, Users, User } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { useAsync } from "@/hooks/useAsync";
import { cn } from "@/lib/cn";
import { downloadRanking, getRanking, listContestCities } from "@/services/contestService";
import type { RankingGroup } from "@/types/contest";

import { formatScore, messageOf } from "./contestStaffUtils";

const PODIUM_TONES = ["border-amber-400 bg-amber-400/10", "border-slate-400 bg-slate-400/10", "border-orange-700/60 bg-orange-700/10"];

/**
 * Ranking (administrators): a group's score is its best photo (average of the jurors' totals,
 * out of 30), its second photo breaks ties. Groups without a scored photo come last, unranked.
 */
export function ContestRankingView() {
  const [cityId, setCityId] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const citiesLoader = useCallback((signal: AbortSignal) => listContestCities(signal), []);
  const { state: cities } = useAsync(citiesLoader, 0);
  const loader = useCallback((signal: AbortSignal) => getRanking(cityId, signal), [cityId]);
  const { state } = useAsync(loader, version);

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadRanking(cityId);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  const groups = state.status === "success" ? state.data.data : [];
  const podium = groups.filter((group) => group.rank !== null && group.rank <= 3);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-40 flex-1 space-y-1">
          <span className="block font-medium text-muted">Ville</span>
          <select value={cityId ?? ""} onChange={(event) => setCityId(event.target.value ? Number(event.target.value) : null)} className={INPUT_CLASS}>
            <option value="">Toutes les villes</option>
            {cities.status === "success" &&
              cities.data.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
          </select>
        </label>
        <Button icon={RefreshCw} onClick={() => setVersion((value) => value + 1)} className="px-2 py-1.5 text-xs">
          Actualiser
        </Button>
        <Button icon={Download} onClick={() => void download()} disabled={busy || groups.length === 0} className="px-2 py-1.5 text-xs">
          CSV
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {state.status === "loading" && <p className="text-muted">Chargement du classement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-danger">
          {state.error.message}
        </p>
      )}

      {state.status === "success" && (
        <>
          <p className="flex items-start gap-1.5 text-muted">
            {(state.data.meta.judging_open || state.data.meta.below_minimum > 0) && <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />}
            {state.data.meta.judging_open ? "Notation encore ouverte : classement provisoire. " : "Notation close. "}
            {state.data.meta.scored_photos}/{state.data.meta.photos} photo(s) validée(s) notée(s)
            {state.data.meta.below_minimum > 0 && `, ${state.data.meta.below_minimum} sous le minimum de ${state.data.meta.minimum} note(s)`}.
          </p>

          {podium.length > 0 && (
            <section aria-label="Podium" className="grid grid-cols-3 gap-2">
              {podium.slice(0, 3).map((group) => (
                <div key={group.key} className={cn("space-y-1 rounded-md border p-2", PODIUM_TONES[(group.rank ?? 1) - 1])}>
                  <p className="flex items-center gap-1 font-semibold">
                    <Medal className="size-3.5" aria-hidden />
                    {group.rank === 1 ? "1er" : `${group.rank}e`}
                  </p>
                  <p className="truncate font-medium" title={group.name}>
                    {group.name}
                  </p>
                  <p className="text-muted">{formatScore(group.best)} / 30</p>
                </div>
              ))}
            </section>
          )}

          {groups.length === 0 ? (
            <p className="rounded-md border border-border p-3 text-muted">Aucune photo validée pour le moment.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left">
                <thead className="bg-surface-hover text-muted">
                  <tr>
                    <th className="px-2 py-1.5 font-medium">Rang</th>
                    <th className="px-2 py-1.5 font-medium">Groupe</th>
                    <th className="px-2 py-1.5 text-right font-medium">Meilleure</th>
                    <th className="px-2 py-1.5 text-right font-medium">2e</th>
                    <th className="px-2 py-1.5 text-right font-medium">Photos</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <RankingRow key={group.key} group={group} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RankingRow({ group }: { group: RankingGroup }) {
  const Icon = group.type === "team" ? Users : User;
  return (
    <tr className="border-t border-border align-top">
      <td className="px-2 py-1.5 font-mono">{group.rank ?? "—"}</td>
      <td className="px-2 py-1.5">
        <p className="flex items-center gap-1 font-medium">
          <Icon className="size-3.5 shrink-0 text-muted" aria-label={group.type === "team" ? "Équipe" : "Participant seul"} />
          {group.name}
        </p>
        <p className="text-muted">
          {[group.city, group.school, group.communes.join(", ")].filter(Boolean).join(" · ")}
        </p>
        {group.best_photo && <p className="text-muted">« {group.best_photo.title} »</p>}
      </td>
      <td className="px-2 py-1.5 text-right font-mono">{formatScore(group.best)}</td>
      <td className="px-2 py-1.5 text-right font-mono">{formatScore(group.second)}</td>
      <td className="px-2 py-1.5 text-right font-mono">
        {group.scored_photos}/{group.photos}
      </td>
    </tr>
  );
}
