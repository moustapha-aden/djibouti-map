<?php

namespace App\Modules\ContestCore\Http\Resources;

use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Support\PhoneNumber;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Participant as seen by the referent of the school (or an administrator) to check a parental
 * consent: identity, school, consent status. The parent's number stays masked.
 *
 * @mixin ContestParticipant
 */
class ReferentParticipantResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'pseudonym' => $this->pseudonym,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'age' => $this->birth_date->age,
            'city' => $this->city?->display_name,
            'school' => $this->school ? ['id' => $this->school->id, 'name' => $this->school->name] : null,
            'minor' => $this->isMinor(),
            'guardian_phone' => $this->guardian_phone ? PhoneNumber::mask($this->guardian_phone) : null,
            'guardian_consent_status' => $this->guardian_consent_status->value,
            'guardian_consent_label' => $this->guardian_consent_status->label(),
            'guardian_consent_method' => $this->guardian_consent_method?->label(),
            'registered_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
