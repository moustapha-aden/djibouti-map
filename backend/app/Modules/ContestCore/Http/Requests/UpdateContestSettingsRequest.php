<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Partial update of the contest settings (administrators only).
 */
class UpdateContestSettingsRequest extends FormRequest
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
        $rules = [];
        foreach (ContestSettingKey::cases() as $key) {
            $rules[$key->value] = ['sometimes', ...$key->rules()];
        }

        return $rules;
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        $attributes = [];
        foreach (ContestSettingKey::cases() as $key) {
            $attributes[$key->value] = mb_strtolower($key->label());
        }

        return $attributes;
    }
}
