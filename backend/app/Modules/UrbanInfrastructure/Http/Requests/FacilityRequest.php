<?php

namespace App\Modules\UrbanInfrastructure\Http\Requests;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Services\GeometryValidator;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Models\Facility;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation shared by the create and update requests of a facility.
 */
abstract class FacilityRequest extends FormRequest
{
    abstract protected function isCreation(): bool;

    private string $denialReason = DataAccess::NO_PERMISSION;

    /**
     * Managers and administrators may write; official records and the official status are
     * reserved to administrators (see DataAccess). Also enforced without the frontend.
     */
    public function authorize(): bool
    {
        $record = $this->route('facility');
        $reason = DataAccess::denialReason($this->user(), $record instanceof Facility ? $record : null, $this->input('data_status'));
        $this->denialReason = $reason ?? $this->denialReason;

        return $reason === null;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException($this->denialReason);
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
