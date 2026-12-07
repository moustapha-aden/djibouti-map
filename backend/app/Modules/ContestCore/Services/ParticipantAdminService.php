<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestCore\Models\ContestTeamMember;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\Users\Services\SessionTerminator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Administration of the participants and teams: lists, account suspension, deletion of a
 * participant without photos, removal of a team member and dissolution of a team. Photos
 * already sent stay attached to their team (Q4).
 */
class ParticipantAdminService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly SessionTerminator $sessions,
    ) {}

    /**
     * @param  array{city_id?: int|null, school_id?: int|null, consent?: string|null, q?: string|null}  $filters
     * @return LengthAwarePaginator<int, ContestParticipant>
     */
    public function participants(array $filters, int $perPage = 30): LengthAwarePaginator
    {
        $search = $this->like($filters['q'] ?? null);

        return ContestParticipant::query()
            ->with(['user:id,phone,is_active', 'city:id,display_name', 'school:id,name', 'membership.team:id,name,dissolved_at'])
            ->withCount('submissions')
            ->when($filters['city_id'] ?? null, fn (Builder $query, int $cityId) => $query->where('city_id', $cityId))
            ->when($filters['school_id'] ?? null, fn (Builder $query, int $schoolId) => $query->where('school_id', $schoolId))
            ->when($filters['consent'] ?? null, fn (Builder $query, string $consent) => $query->where('guardian_consent_status', $consent))
            ->when($search !== null, fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->whereLike('pseudonym', $search)->orWhereLike('first_name', $search)->orWhereLike('last_name', $search)
                ->orWhereHas('user', fn (Builder $user) => $user->whereLike('phone', $search))))
            ->orderBy('last_name')->orderBy('first_name')
            ->paginate($perPage);
    }

    /**
     * @param  array{city_id?: int|null, q?: string|null, dissolved?: bool}  $filters
     * @return LengthAwarePaginator<int, ContestTeam>
     */
    public function teams(array $filters, int $perPage = 30): LengthAwarePaginator
    {
        $search = $this->like($filters['q'] ?? null);

        return ContestTeam::query()
            ->with(['school:id,name', 'members.participant:id,first_name,last_name,pseudonym,user_id', 'members.participant.user:id,is_active', 'reservation.commune.district:id,name'])
            ->withCount('submissions')
            ->when(! ($filters['dissolved'] ?? false), fn (Builder $query) => $query->whereNull('dissolved_at'))
            ->when($filters['city_id'] ?? null, fn (Builder $query, int $cityId) => $query->where('city_id', $cityId))
            ->when($search !== null, fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->whereLike('name', $search)->orWhereLike('invite_code', $search)))
            ->orderBy('name')
            ->paginate($perPage);
    }

    /** Suspends or restores the participant's account; a suspension closes their sessions at once. */
    public function setActive(ContestParticipant $participant, bool $active, User $actor): ContestParticipant
    {
        DB::transaction(function () use ($participant, $active, $actor): void {
            $user = User::query()->whereKey($participant->user_id)->lockForUpdate()->firstOrFail();
            if ($user->is_active === $active) {
                return;
            }
            $user->is_active = $active;
            $user->save();

            $this->audit->record($active ? 'participant_activated' : 'participant_deactivated', 'contest_participant', $participant->id, $participant->journalLabel(), [
                'is_active' => ['old' => ! $active, 'new' => $active],
            ], actor: $actor);
        });
        if (! $active) {
            $this->sessions->terminateOtherSessions($participant->user);
        }

        return $participant;
    }

    /** Deletes a participant and their account; refused once they have sent a photo (it is kept). */
    public function delete(ContestParticipant $participant, User $actor): void
    {
        DB::transaction(function () use ($participant, $actor): void {
            $participant = ContestParticipant::query()->whereKey($participant->id)->lockForUpdate()->firstOrFail();
            if (Submission::query()->where('participant_id', $participant->id)->exists()) {
                throw new HttpException(409, 'Ce participant a envoyé des photos : suspendez son compte ou retirez ses photos au lieu de le supprimer.');
            }

            $team = $this->detach($participant);
            ContestReservation::query()->where('participant_id', $participant->id)->delete();
            $label = $participant->journalLabel();
            $userId = $participant->user_id;
            $participant->delete();
            User::query()->whereKey($userId)->delete();

            $this->audit->record('deleted', 'contest_participant', $participant->id, $label, [
                'team' => $team?->journalLabel(),
                'team_dissolved' => $team?->dissolved_at !== null,
            ], actor: $actor);
        });
    }

    /** Removes a member from their team (the team is dissolved when it becomes empty). */
    public function removeMember(ContestTeam $team, ContestParticipant $participant, User $actor): ContestTeam
    {
        DB::transaction(function () use ($team, $participant, $actor): void {
            $membership = ContestTeamMember::query()->where('team_id', $team->id)->where('participant_id', $participant->id)->lockForUpdate()->first();
            if ($membership === null) {
                throw new HttpException(404, 'Ce participant ne fait pas partie de cette équipe.');
            }
            $team = $this->detach($participant);

            $this->audit->record('team_member_removed', 'contest_team', $team->id, $team->journalLabel(), [
                'participant' => $participant->journalLabel(),
                'dissolved' => $team->dissolved_at !== null,
            ], actor: $actor);
        });

        return $team->refresh();
    }

    /** Dissolves a team: members are released and its reservation freed; its photos stay (Q4). */
    public function dissolve(ContestTeam $team, User $actor): ContestTeam
    {
        DB::transaction(function () use ($team, $actor): void {
            $team = ContestTeam::query()->whereKey($team->id)->lockForUpdate()->firstOrFail();
            if ($team->dissolved_at !== null) {
                throw new HttpException(409, 'Cette équipe est déjà dissoute.');
            }
            $members = ContestTeamMember::query()->where('team_id', $team->id)->count();
            ContestTeamMember::query()->where('team_id', $team->id)->delete();
            $freed = ContestReservation::query()->where('team_id', $team->id)->delete();
            $team->forceFill(['dissolved_at' => now()])->save();

            $this->audit->record('team_dissolved', 'contest_team', $team->id, $team->journalLabel(), [
                'members' => $members,
                'reservation_freed' => $freed > 0,
            ], actor: $actor);
        });

        return $team->refresh();
    }

    /** Takes the participant out of their team, dissolving it when it becomes empty. */
    private function detach(ContestParticipant $participant): ?ContestTeam
    {
        $membership = ContestTeamMember::query()->with('team')->where('participant_id', $participant->id)->lockForUpdate()->first();
        if ($membership === null) {
            return null;
        }
        $team = $membership->team;
        $membership->delete();
        if (! $team->members()->exists()) {
            $team->forceFill(['dissolved_at' => now()])->save();
            ContestReservation::query()->where('team_id', $team->id)->delete();
        }

        return $team;
    }

    private function like(?string $search): ?string
    {
        $search = trim((string) $search);

        return $search === '' ? null : '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search).'%';
    }
}
