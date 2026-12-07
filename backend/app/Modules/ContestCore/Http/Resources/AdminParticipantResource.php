<?php

namespace App\Modules\ContestCore\Http\Resources;

use App\Modules\ContestCore\Models\ContestParticipant;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A participant as the administrators see them (name and phone included).
 *
 * @mixin ContestParticipant
 */
class AdminParticipantResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $team = $this->membership?->team;

        return [
            'id' => $this->id,
            'name' => $this->fullName(),
            'pseudonym' => $this->pseudonym,
            'phone' => $this->user?->phone,
            'is_active' => (bool) $this->user?->is_active,
            'minor' => $this->isMinor(),
            'consent' => $this->guardian_consent_status->value,
            'consent_label' => $this->guardian_consent_status->label(),
            'city' => $this->city ? ['id' => $this->city->id, 'name' => $this->city->display_name] : null,
            'school' => $this->school?->name,
            'team' => $team ? ['id' => $team->id, 'name' => $team->name] : null,
            'submissions_count' => (int) ($this->submissions_count ?? 0),
            'registered_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
