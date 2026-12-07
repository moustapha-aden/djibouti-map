"use client";

import { Ban, ChevronLeft, ChevronRight, Search, Trash2, UserCheck, UserMinus, UsersRound } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { INPUT_CLASS } from "@/components/ui/FormField";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAsync } from "@/hooks/useAsync";
import { cn } from "@/lib/cn";
import { deleteParticipant, dissolveTeam, listAdminParticipants, listAdminTeams, listContestCities, removeTeamMember, setParticipantActive } from "@/services/contestService";
import type { AdminParticipant, AdminTeam, PageMeta } from "@/types/contest";

import { messageOf } from "./contestStaffUtils";

/**
 * « Concours : participants et équipes » (administrators): suspend or delete a participant
 * (deletion is refused once they have sent a photo), remove a team member, dissolve a team.
 * Photos already sent stay with their team (question Q4).
 */
export function ContestParticipantsPanel() {
  const [tab, setTab] = useState<"participants" | "teams">("participants");
  const [cityId, setCityId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const citiesLoader = useCallback((signal: AbortSignal) => listContestCities(signal), []);
  const { state: cities } = useAsync(citiesLoader, 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQ(search.trim());
  };

  return (
    <div className="space-y-3 text-xs">
      <div role="tablist" aria-label="Participants et équipes" className="grid grid-cols-2 gap-1 rounded-md bg-surface-hover p-1">
        {(
          [
            ["participants", "Participants"],
            ["teams", "Équipes"],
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

      <form onSubmit={submit} className="flex gap-2">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={tab === "participants" ? "Nom, pseudonyme, téléphone…" : "Nom ou code d'équipe…"}
          aria-label="Rechercher"
          className={INPUT_CLASS}
        />
        <Button type="submit" icon={Search} className="px-2 py-1.5 text-xs">
          Chercher
        </Button>
      </form>
      <select value={cityId ?? ""} onChange={(event) => setCityId(event.target.value ? Number(event.target.value) : null)} aria-label="Ville" className={INPUT_CLASS}>
        <option value="">Toutes les villes</option>
        {cities.status === "success" &&
          cities.data.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
            </option>
          ))}
      </select>

      {tab === "participants" ? <ParticipantList key={`${cityId}-${q}`} cityId={cityId} q={q} /> : <TeamList key={`${cityId}-${q}`} cityId={cityId} q={q} />}
    </div>
  );
}

function Pager({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) {
  if (meta.last_page <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2">
      <Button icon={ChevronLeft} disabled={meta.current_page <= 1} onClick={() => onPage(meta.current_page - 1)} className="px-2 py-1 text-xs">
        Précédente
      </Button>
      <span className="text-muted">
        {meta.current_page} / {meta.last_page}
      </span>
      <Button icon={ChevronRight} disabled={meta.current_page >= meta.last_page} onClick={() => onPage(meta.current_page + 1)} className="px-2 py-1 text-xs">
        Suivante
      </Button>
    </div>
  );
}

function ParticipantList({ cityId, q }: { cityId: number | null; q: string }) {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loader = useCallback((signal: AbortSignal) => listAdminParticipants({ city_id: cityId, q, page }, signal), [cityId, q, page]);
  const { state } = useAsync(loader, version);

  const run = async (id: number, action: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(null);
    }
  };

  const toggle = (participant: AdminParticipant) => {
    if (participant.is_active && !window.confirm(`Suspendre le compte de ${participant.name} ? Il sera déconnecté et ne pourra plus se connecter.`)) return;
    void run(participant.id, () => setParticipantActive(participant.id, !participant.is_active));
  };

  const remove = (participant: AdminParticipant) => {
    if (!window.confirm(`Supprimer définitivement ${participant.name} et son compte ? Cette action est irréversible.`)) return;
    void run(participant.id, () => deleteParticipant(participant.id));
  };

  if (state.status === "loading") return <p className="text-muted">Chargement…</p>;
  if (state.status === "error") {
    return (
      <p role="alert" className="text-danger">
        {state.error.message}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-muted">{state.data.meta.total} participant(s)</p>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {state.data.data.length === 0 && <p className="rounded-md border border-border p-3 text-muted">Aucun participant.</p>}
      <ul className="space-y-2">
        {state.data.data.map((participant) => (
          <li key={participant.id} className={cn("space-y-1.5 rounded-md border border-border p-2", busy === participant.id && "opacity-60")}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{participant.name}</p>
                <p className="text-muted">
                  {participant.pseudonym}
                  {participant.phone && ` · ${participant.phone}`}
                </p>
              </div>
              <span className="flex shrink-0 flex-wrap justify-end gap-1">
                {!participant.is_active && <StatusBadge tone="danger">Suspendu</StatusBadge>}
                {participant.minor && <StatusBadge tone={participant.consent === "pending" ? "warning" : "neutral"}>Mineur · {participant.consent_label}</StatusBadge>}
              </span>
            </div>
            <p className="text-muted">
              {[participant.city?.name, participant.school, participant.team ? `équipe ${participant.team.name}` : "seul", `${participant.submissions_count} photo(s)`].filter(Boolean).join(" · ")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button icon={participant.is_active ? Ban : UserCheck} onClick={() => toggle(participant)} disabled={busy !== null} className="px-2 py-1 text-xs">
                {participant.is_active ? "Suspendre" : "Réactiver"}
              </Button>
              <Button
                icon={Trash2}
                variant="ghost"
                onClick={() => remove(participant)}
                disabled={busy !== null || participant.submissions_count > 0}
                title={participant.submissions_count > 0 ? "Impossible : ce participant a envoyé des photos" : undefined}
                className="px-2 py-1 text-xs"
              >
                Supprimer
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Pager meta={state.data.meta} onPage={setPage} />
    </div>
  );
}

function TeamList({ cityId, q }: { cityId: number | null; q: string }) {
  const [page, setPage] = useState(1);
  const [dissolved, setDissolved] = useState(false);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loader = useCallback((signal: AbortSignal) => listAdminTeams({ city_id: cityId, q, dissolved, page }, signal), [cityId, q, dissolved, page]);
  const { state } = useAsync(loader, version);

  const run = async (id: number, action: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(null);
    }
  };

  const removeMember = (team: AdminTeam, member: AdminTeam["members"][number]) => {
    const last = team.members.length === 1;
    if (!window.confirm(`Retirer ${member.name ?? member.pseudonym} de l'équipe ${team.name} ?${last ? " C'est le dernier membre : l'équipe sera dissoute et sa réservation libérée." : ""}`)) return;
    void run(team.id, () => removeTeamMember(team.id, member.participant_id));
  };

  const dissolve = (team: AdminTeam) => {
    if (!window.confirm(`Dissoudre l'équipe ${team.name} ? Les membres redeviennent seuls et la réservation est libérée. Les photos déjà envoyées restent à l'équipe.`)) return;
    void run(team.id, () => dissolveTeam(team.id));
  };

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={dissolved} onChange={(event) => setDissolved(event.target.checked)} />
        Afficher aussi les équipes dissoutes
      </label>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {state.status === "loading" && <p className="text-muted">Chargement…</p>}
      {state.status === "error" && (
        <p role="alert" className="text-danger">
          {state.error.message}
        </p>
      )}
      {state.status === "success" && (
        <>
          <p className="text-muted">{state.data.meta.total} équipe(s)</p>
          {state.data.data.length === 0 && <p className="rounded-md border border-border p-3 text-muted">Aucune équipe.</p>}
          <ul className="space-y-2">
            {state.data.data.map((team) => (
              <li key={team.id} className={cn("space-y-1.5 rounded-md border border-border p-2", busy === team.id && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate font-medium">
                      <UsersRound className="size-3.5 shrink-0 text-muted" aria-hidden />
                      {team.name}
                    </p>
                    <p className="text-muted">
                      Code {team.invite_code}
                      {team.school && ` · ${team.school}`}
                      {` · ${team.commune ?? "pas de commune"} · ${team.submissions_count} photo(s)`}
                    </p>
                  </div>
                  {team.dissolved_at && <StatusBadge tone="neutral">Dissoute</StatusBadge>}
                </div>
                {team.members.length > 0 && (
                  <ul className="space-y-1">
                    {team.members.map((member) => (
                      <li key={member.participant_id} className="flex items-center justify-between gap-2 rounded bg-surface-hover px-2 py-1">
                        <span className="truncate">
                          {member.name} <span className="text-muted">({member.pseudonym})</span>
                          {!member.is_active && <span className="text-danger"> · suspendu</span>}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeMember(team, member)}
                          disabled={busy !== null}
                          aria-label={`Retirer ${member.name ?? member.pseudonym} de l'équipe`}
                          className="shrink-0 rounded p-1 text-muted hover:bg-surface hover:text-danger disabled:opacity-50"
                        >
                          <UserMinus className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {!team.dissolved_at && (
                  <Button icon={Trash2} variant="ghost" onClick={() => dissolve(team)} disabled={busy !== null} className="px-2 py-1 text-xs">
                    Dissoudre l&apos;équipe
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Pager meta={state.data.meta} onPage={setPage} />
        </>
      )}
    </div>
  );
}
