"use client";

import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { useAsync } from "@/hooks/useAsync";
import { cn } from "@/lib/cn";
import { getJudgingProgress, setJudgingOpen } from "@/services/contestService";

import { ContestRankingView } from "./ContestRankingView";
import { messageOf } from "./contestStaffUtils";

/** « Concours : notation et classement » (administrators): two tabs. */
export function ContestJudgingAdminPanel() {
  const [tab, setTab] = useState<"judging" | "ranking">("judging");
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Notation et classement" className="grid grid-cols-2 gap-1 rounded-md bg-surface-hover p-1 text-xs">
        {(
          [
            ["judging", "Notation"],
            ["ranking", "Classement"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn("rounded px-2 py-1.5 font-medium", tab === id ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground")}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "judging" ? <JudgingProgressView /> : <ContestRankingView />}
    </div>
  );
}

/**
 * « Concours : notation » (administrators): opens and closes the scoring, follows each juror's
 * progress. Closing is refused by the API while a validated photo has fewer scores than the
 * minimum (question Q10); the minimum itself is a contest setting.
 */
function JudgingProgressView() {
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loader = useCallback((signal: AbortSignal) => getJudgingProgress(signal), []);
  const { state } = useAsync(loader, version);

  if (state.status === "loading") return <p className="text-xs text-muted">Chargement…</p>;
  if (state.status === "error") return <p className="text-xs text-danger">{state.error.message}</p>;
  const progress = state.data;

  const toggle = async (open: boolean) => {
    if (!open && !window.confirm("Clore la notation ? Les jurés ne pourront plus modifier leurs notes.")) return;
    setBusy(true);
    setError(null);
    try {
      await setJudgingOpen(open);
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <section className="space-y-2">
        <div className={busy ? "pointer-events-none opacity-60" : undefined}>
          <Switch
            label="Notation ouverte"
            description={progress.judging_open ? "Les jurés notent et peuvent modifier leurs notes." : "Les jurés voient les photos mais ne peuvent pas noter."}
            checked={progress.judging_open}
            onChange={(checked) => void toggle(checked)}
          />
        </div>
        {error && (
          <p role="alert" className="flex items-start gap-1.5 rounded-md bg-danger/10 px-2 py-1.5 text-danger">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </section>

      <section aria-label="Synthèse" className="grid grid-cols-3 gap-2">
        <div className="rounded-md border border-border p-2">
          <p className="text-lg font-semibold">{progress.total}</p>
          <p className="text-muted">photo(s) validée(s)</p>
        </div>
        <div className="rounded-md border border-border p-2">
          <p className="text-lg font-semibold">{progress.minimum}</p>
          <p className="text-muted">note(s) minimum par photo</p>
        </div>
        <div className="rounded-md border border-border p-2">
          <p className={progress.below_minimum > 0 ? "text-lg font-semibold text-warning" : "text-lg font-semibold text-success"}>{progress.below_minimum}</p>
          <p className="text-muted">photo(s) sous le minimum</p>
        </div>
      </section>
      <p className="flex items-start gap-1.5 text-muted">
        {progress.below_minimum > 0 ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />}
        {progress.below_minimum > 0
          ? `La clôture restera impossible tant que ${progress.below_minimum} photo(s) ont moins de ${progress.minimum} note(s).`
          : "Toutes les photos validées ont assez de notes : la notation peut être close."}
      </p>

      <section aria-label="Jurés" className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Avancement des jurés</h3>
          <Button icon={RefreshCw} onClick={() => setVersion((value) => value + 1)} className="px-2 py-1 text-xs">
            Actualiser
          </Button>
        </div>
        {progress.jurors.length === 0 && <p className="text-muted">Aucun compte juré. Créez-en depuis « Utilisateurs ».</p>}
        <ul className="space-y-2">
          {progress.jurors.map((juror) => {
            const percent = progress.total > 0 ? Math.round((juror.scored / progress.total) * 100) : 0;
            return (
              <li key={juror.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">{juror.name ?? `Juré n°${juror.id}`}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {!juror.is_active && <StatusBadge tone="neutral">Désactivé</StatusBadge>}
                    <span className="font-mono">
                      {juror.scored}/{progress.total}
                    </span>
                  </span>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-surface-hover"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={juror.scored}
                  aria-label={`Avancement de ${juror.name ?? "ce juré"}`}
                >
                  <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
