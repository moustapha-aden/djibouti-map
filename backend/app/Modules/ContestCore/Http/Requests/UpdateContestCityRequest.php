<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Opening / closing of registrations and display name of a contest city (administrators).
 */
class UpdateContestCityRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestAdminister) ?? false;
    }

    /**
     * @return array<string, list<string>>
     */
    public function rules(): array
    {
        return [
            'registration_open' => ['sometimes', 'boolean'],
            'display_name' => ['sometimes', 'string', 'min:2', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['registration_open' => 'ouverture des inscriptions', 'display_name' => 'nom'];
    }
}
