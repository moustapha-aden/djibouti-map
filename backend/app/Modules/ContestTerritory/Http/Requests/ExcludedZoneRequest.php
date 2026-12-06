<?php

namespace App\Modules\ContestTerritory\Http\Requests;

use App\Modules\ContestTerritory\Enums\ExclusionReason;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\ContestTerritory\Rules\ValidZoneGeometry;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Creation (POST) or partial update (PATCH) of an excluded zone. Without city, the zone
 * applies to every city.
 */
class ExcludedZoneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestMap) ?? false;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name')) {
            $this->merge(['name' => trim((string) $this->input('name'))]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $required = $this->route('zone') instanceof ExcludedZone ? 'sometimes' : 'required';

        return [
            'name' => [$required, 'string', 'max:150'],
            'reason' => [$required, Rule::enum(ExclusionReason::class)],
            'city_id' => ['sometimes', 'nullable', 'integer', Rule::exists('contest_cities', 'id')],
            'geometry' => [$required, 'array', new ValidZoneGeometry(singlePolygon: false)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['name' => 'nom', 'reason' => 'motif', 'city_id' => 'ville', 'geometry' => 'tracé'];
    }
}
