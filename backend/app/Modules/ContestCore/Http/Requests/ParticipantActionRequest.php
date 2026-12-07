<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Actions of a registered participant: parental consent code, team, reservation.
 * The rules depend on the route.
 */
class ParticipantActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestParticipate) ?? false;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return match (str_replace('api.v1.', '', (string) $this->route()?->getName())) {
            'contest.guardian-consent.verify' => ['code' => ['required', 'string', 'digits:6']],
            'contest.teams.store' => ['name' => ['required', 'string', 'min:2', 'max:80']],
            'contest.teams.join' => ['invite_code' => ['required', 'string', 'max:12']],
            'contest.reservation.update' => ['commune_id' => ['required', 'integer'], 'neighborhood_id' => ['sometimes', 'nullable', 'integer']],
            default => [],
        };
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['code' => 'code', 'name' => 'nom de l\'équipe', 'invite_code' => 'code d\'équipe', 'commune_id' => 'commune', 'neighborhood_id' => 'quartier'];
    }
}
