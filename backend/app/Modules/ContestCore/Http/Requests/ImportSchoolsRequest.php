<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Import of the list of schools (CSV « nom ; ville ; commune ») with its source.
 */
class ImportSchoolsRequest extends FormRequest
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
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:2048'],
            'source' => ['required', 'string', 'min:3', 'max:255'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['file' => 'fichier', 'source' => 'source'];
    }
}
