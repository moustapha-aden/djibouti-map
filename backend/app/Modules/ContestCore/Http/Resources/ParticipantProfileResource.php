<?php

namespace App\Modules\ContestCore\Http\Resources;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestCore\Models\ContestTeamMember;
use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestCore\Support\PhoneNumber;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The participant's own space (GET /contest/me): registration, parental consent, team and
 * reservation. Team mates are shown by first name and initial only.
 *
 * @mixin User
 */
class ParticipantProfileResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var ContestParticipant|null $participant */
        $participant = $this->participant()->with(['city', 'school', 'membership.team.members.participant', 'reservation.commune.district:id,name', 'reservation.neighborhood:id,name'])->first();
        $team = $participant?->membership?->team;
        /** @var ContestReservation|null $reservation */
        $reservation = $team !== null ? $team->reservation()->with(['commune.district:id,name', 'neighborhood:id,name'])->first() : $participant?->reservation;

        return [
            'phone' => $this->phone,
            'registered' => $participant !== null,
            'participant' => $participant === null ? null : [
                'first_name' => $participant->first_name,
                'last_name' => $participant->last_name,
                'birth_date' => $participant->birth_date->toDateString(),
                'pseudonym' => $participant->pseudonym,
                'city' => ['id' => $participant->city_id, 'name' => $participant->city->display_name],
                'school' => $participant->school ? ['id' => $participant->school->id, 'name' => $participant->school->name] : null,
                'minor' => $participant->isMinor(),
                'guardian_phone' => $participant->guardian_phone ? PhoneNumber::mask($participant->guardian_phone) : null,
                'guardian_consent_status' => $participant->guardian_consent_status->value,
                'guardian_consent_label' => $participant->guardian_consent_status->label(),
                'can_participate' => $participant->guardian_consent_status->allowsParticipation(),
            ],
            'team' => $team === null ? null : [
                'id' => $team->id,
                'name' => $team->name,
                'invite_code' => $team->invite_code,
                'max_members' => app(ContestSettings::class)->maxTeamMembers(),
                'members' => $team->members->sortBy('joined_at')->values()->map(fn (ContestTeamMember $member): array => [
                    'name' => trim($member->participant->first_name.' '.mb_substr($member->participant->last_name, 0, 1).'.'),
                    'is_me' => $member->participant_id === $participant?->id,
                ])->all(),
            ],
            'reservation' => $reservation === null ? null : [
                'commune' => ['id' => $reservation->commune_id, 'name' => $reservation->commune->journalLabel()],
                'neighborhood' => $reservation->neighborhood ? ['id' => $reservation->neighborhood->id, 'name' => $reservation->neighborhood->name] : null,
                'by_team' => $reservation->team_id !== null,
            ],
        ];
    }
}
