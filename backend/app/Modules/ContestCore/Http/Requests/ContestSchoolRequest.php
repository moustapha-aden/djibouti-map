<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\Districts\Models\District;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Creation (POST) or update (PATCH) of a school. With `facility_id` (an OSM education
 * facility of the map), the name may be omitted: it is taken from the facility.
 */
class ContestSchoolRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestAdminister) ?? false;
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
        $school = $this->route('school');
        $isUpdate = $school instanceof ContestSchool;

        return [
            'name' => [$isUpdate ? 'sometimes' : 'required_without:facility_id', 'nullable', 'string', 'min:2', 'max:200'],
            'city_id' => [$isUpdate ? 'sometimes' : 'required', 'integer', Rule::exists('contest_cities', 'id')],
            'district_id' => ['sometimes', 'nullable', 'integer', Rule::exists('districts', 'id')],
            'facility_id' => [
                'sometimes', 'nullable', 'integer',
                Rule::exists('facilities', 'id')->where('category', FacilityCategory::Education->value),
                Rule::unique('contest_schools', 'facility_id')->ignore($isUpdate ? $school->id : null),
            ],
            'source' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }
                $school = $this->route('school');
                $cityId = $this->input('city_id', $school instanceof ContestSchool ? $school->city_id : null);
                $regionId = ContestCity::query()->whereKey($cityId)->value('region_id');

                $districtId = $this->input('district_id');
                if ($districtId !== null && District::query()->whereKey($districtId)->value('region_id') !== $regionId) {
                    $validator->errors()->add('district_id', 'Cette commune n\'appartient pas à la ville de l\'établissement.');
                }

                $name = $this->input('name') ?: ($this->input('facility_id') ? DB::table('facilities')->where('id', $this->input('facility_id'))->value('name') : null);
                if ($name !== null && DB::table('contest_schools')
                    ->where('city_id', $cityId)
                    ->whereRaw('lower(name) = lower(?)', [$name])
                    ->when($school instanceof ContestSchool, fn ($query) => $query->where('id', '!=', $school->id))
                    ->exists()) {
                    $validator->errors()->add('name', 'Un établissement porte déjà ce nom dans cette ville.');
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
            'name.required_without' => 'Indiquez le nom de l\'établissement ou choisissez un équipement de la carte.',
            'facility_id.exists' => 'Cet équipement n\'existe pas ou n\'est pas un établissement d\'enseignement.',
            'facility_id.unique' => 'Cet équipement est déjà rattaché à un établissement du concours.',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['name' => 'nom', 'city_id' => 'ville', 'district_id' => 'commune', 'facility_id' => 'équipement'];
    }
}
