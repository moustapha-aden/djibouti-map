<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestCore\Models\ContestTeamMember;
use App\Modules\ContestSubmissions\Services\SubmissionService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Teams: created by a participant, joined with the invitation code, one team at most per
 * participant, all members from the same city. Defaults of questions Q3 and Q4:
 * at most N members (setting), joining a team cancels one's own reservation, and a
 * team left by its last member is dissolved together with its reservation.
 */
class TeamService
{
    /** Invitation code characters: no 0/O, 1/I/L. */
    private const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private const CODE_LENGTH = 6;

    public function __construct(
        private readonly ContestSettings $settings,
        private readonly AuditLogger $audit,
    ) {}

    /** The creator's own reservation, if any, becomes the team's. */
    public function create(ContestParticipant $participant, string $name, User $actor): ContestTeam
    {
        return DB::transaction(function () use ($participant, $name, $actor): ContestTeam {
            $this->ensureNoTeam($participant);
            $this->ensureNoSoloPhotos($participant);

            $team = new ContestTeam;
            $team->forceFill([
                'name' => $name,
                'invite_code' => $this->newCode(),
                'city_id' => $participant->city_id,
                'school_id' => $participant->school_id,
                'created_by' => $actor->id,
            ])->save();

            ContestTeamMember::query()->create(['team_id' => $team->id, 'participant_id' => $participant->id, 'joined_at' => now()]);
            ContestReservation::query()->where('participant_id', $participant->id)->update(['participant_id' => null, 'team_id' => $team->id]);

            $this->audit->record('created', 'contest_team', $team->id, $team->journalLabel(), ['by' => $participant->journalLabel()], actor: $actor);

            return $team;
        });
    }

    public function join(ContestParticipant $participant, string $code, User $actor): ContestTeam
    {
        return DB::transaction(function () use ($participant, $code, $actor): ContestTeam {
            $this->ensureNoTeam($participant);
            $this->ensureNoSoloPhotos($participant);

            $team = ContestTeam::query()->active()->where('invite_code', strtoupper(trim($code)))->lockForUpdate()->first();
            if ($team === null) {
                throw ValidationException::withMessages(['invite_code' => 'Aucune équipe ne correspond à ce code.']);
            }
            if ($team->city_id !== $participant->city_id) {
                throw ValidationException::withMessages(['invite_code' => 'Cette équipe participe dans une autre ville que la vôtre.']);
            }
            $max = $this->settings->maxTeamMembers();
            if ($team->members()->count() >= $max) {
                throw ValidationException::withMessages(['invite_code' => "Cette équipe est complète ({$max} membres au maximum)."]);
            }

            $cancelled = ContestReservation::query()->where('participant_id', $participant->id)->delete();
            ContestTeamMember::query()->create(['team_id' => $team->id, 'participant_id' => $participant->id, 'joined_at' => now()]);

            $this->audit->record('team_joined', 'contest_team', $team->id, $team->journalLabel(), [
                'participant' => $participant->journalLabel(),
                'own_reservation_cancelled' => $cancelled > 0,
            ], actor: $actor);

            return $team;
        });
    }

    /** Photos already sent stay with the team they were sent in (Q4, lot 3). */
    public function leave(ContestParticipant $participant, User $actor): void
    {
        DB::transaction(function () use ($participant, $actor): void {
            $membership = $participant->membership()->with('team')->lockForUpdate()->first();
            if ($membership === null) {
                throw ValidationException::withMessages(['team' => 'Vous ne faites partie d\'aucune équipe.']);
            }
            $team = $membership->team;
            $membership->delete();

            $dissolved = ! $team->members()->exists();
            if ($dissolved) {
                $team->forceFill(['dissolved_at' => now()])->save();
                ContestReservation::query()->where('team_id', $team->id)->delete();
            }

            $this->audit->record('team_left', 'contest_team', $team->id, $team->journalLabel(), [
                'participant' => $participant->journalLabel(),
                'dissolved' => $dissolved,
            ], actor: $actor);
        });
    }

    private function ensureNoTeam(ContestParticipant $participant): void
    {
        if ($participant->membership()->exists()) {
            throw ValidationException::withMessages(['team' => 'Vous faites déjà partie d\'une équipe : quittez-la d\'abord.']);
        }
    }

    /** Question Q2: photos sent alone tie the participant to their own commune. */
    private function ensureNoSoloPhotos(ContestParticipant $participant): void
    {
        if (SubmissionService::groupHasPhotos($participant, null)) {
            throw new HttpException(409, 'Vous avez déjà envoyé des photos seul : vous ne pouvez plus rejoindre ou créer une équipe.');
        }
    }

    private function newCode(): string
    {
        do {
            $code = '';
            for ($i = 0; $i < self::CODE_LENGTH; $i++) {
                $code .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
            }
        } while (ContestTeam::query()->where('invite_code', $code)->exists());

        return $code;
    }
}
