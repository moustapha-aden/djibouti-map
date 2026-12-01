<?php

namespace App\Modules\UrbanInfrastructure\Http\Requests;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Services\GeometryValidator;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation shared by the create and update requests of a facility.
 */
abstract class FacilityRequest extends FormRequest
{
    abstract protected function isCreation(): bool;

    public function authorize(): bool
    {
        // Access control arrives with the Users / Administration modules (Sanctum roles).
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        [$west, $south, $east, $north] = GeometryValidator::DJIBOUTI_ENVELOPE;
        $presence = $this->isCreation() ? 'required' : 'sometimes';

        return [
            'name' => [$presence, 'string', 'max:200'],
            'category' => [$presence, Rule::enum(FacilityCategory::class)],
            'subcategory' => ['nullable', 'string', 'max:50'],
            'description' => ['nullable', 'string', 'max:5000'],
            'address' => ['nullable', 'string', 'max:255'],
            'data_status' => ['sometimes', Rule::enum(DataStatus::class)],
            'source' => ['nullable', 'string', 'max:255', 'required_if:data_status,'.DataStatus::Official->value],
            // Both coordinates together, inside the generous envelope around Djibouti (WGS 84).
            'longitude' => [$this->isCreation() ? 'required' : 'required_with:latitude', 'numeric', "between:{$west},{$east}"],
            'latitude' => [$this->isCreation() ? 'required' : 'required_with:longitude', 'numeric', "between:{$south},{$north}"],
            'metadata' => ['nullable', 'array'],
            'metadata.*' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'longitude.between' => 'La longitude doit être située à Djibouti (WGS 84). Vérifiez l\'ordre longitude/latitude.',
            'latitude.between' => 'La latitude doit être située à Djibouti (WGS 84). Vérifiez l\'ordre longitude/latitude.',
            'source.required_if' => 'Une donnée officielle doit indiquer sa source.',
        ];
    }
}
