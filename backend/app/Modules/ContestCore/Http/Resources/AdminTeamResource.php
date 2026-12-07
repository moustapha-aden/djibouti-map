<?php

namespace App\Modules\ContestCore\Http\Resources;

use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestCore\Models\ContestTeamMember;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A team as the administrators see it, with its members and reserved commune.
 *
 * @mixin ContestTeam
 */
class AdminTeamResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'invite_code' => $this->invite_code,
            'city_id' => $this->city_id,
            'school' => $this->school?->name,
            'dissolved_at' => $this->dissolved_at?->toIso8601String(),
            'commune' => $this->reservation?->commune?->journalLabel(),
            'submissions_count' => (int) ($this->submissions_count ?? 0),
            'members' => $this->members->map(fn (ContestTeamMember $member): array => [
                'participant_id' => $member->participant_id,
                'name' => $member->participant?->fullName(),
                'pseudonym' => $member->participant?->pseudonym,
                'is_active' => (bool) $member->participant?->user?->is_active,
            ])->values()->all(),
        ];
    }
}
