<?php

namespace App\Modules\ContestTerritory\Http\Requests;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\ContestTerritory\Rules\ValidZoneGeometry;
use App\Modules\Districts\Models\District;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Creation (POST) or partial update (PATCH) of a sector. The status is changed separately
 * (POST /contest/sectors/{sector}/status). The commune must belong to the sector's city.
 */
class SectorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestMap) ?? false;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('code')) {
            $this->merge(['code' => Str::upper(trim((string) $this->input('code')))]);
        }
        if ($this->has('name')) {
            $this->merge(['name' => trim((string) $this->input('name'))]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $sector = $this->route('sector');
        $required = $sector instanceof Sector ? 'sometimes' : 'required';

        return [
            'code' => [$required, 'string', 'max:30', 'regex:/^[A-Z0-9]+(-[A-Z0-9]+)*$/', Rule::unique('contest_sectors', 'code')->ignore($sector instanceof Sector ? $sector->id : null)],
            'name' => [$required, 'string', 'max:150'],
            'city_id' => [$required, 'integer', Rule::exists('contest_cities', 'id')],
            'district_id' => ['sometimes', 'nullable', 'integer', Rule::exists('districts', 'id')],
            'capacity' => [$required, 'integer', 'min:1', 'max:1000'],
            'geometry' => [$required, 'array', new ValidZoneGeometry(singlePolygon: true)],
        ];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $districtId = $this->input('district_id');
                if ($districtId === null || $validator->errors()->hasAny(['city_id', 'district_id'])) {
                    return;
                }
                $sector = $this->route('sector');
                $cityId = $this->input('city_id', $sector instanceof Sector ? $sector->city_id : null);
                $regionId = ContestCity::query()->whereKey($cityId)->value('region_id');
                if (District::query()->whereKey($districtId)->value('region_id') !== $regionId) {
                    $validator->errors()->add('district_id', 'Cette commune n\'appartient pas à la ville du secteur.');
                }
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'code.regex' => 'Le code se compose de lettres majuscules et de chiffres séparés par des tirets (ex. DJI-BLS-09).',
            'code.unique' => 'Ce code est déjà utilisé par un autre secteur.',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['code' => 'code', 'name' => 'nom', 'city_id' => 'ville', 'district_id' => 'commune', 'capacity' => 'nombre de places', 'geometry' => 'tracé'];
    }
}
