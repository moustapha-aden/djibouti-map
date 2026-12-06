<?php

namespace App\Modules\Geography\Http\Requests;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Models\AdministrativeArea;
use App\Modules\Geography\Rules\ValidGeometry;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validation shared by the create/update requests of every administrative level.
 */
abstract class AdministrativeAreaRequest extends FormRequest
{
    abstract protected function level(): GeoLevel;

    /** Id of the area being updated, null on creation. */
    abstract protected function ignoredId(): ?int;

    private string $denialReason = DataAccess::NO_PERMISSION;

    /**
     * Managers and administrators may write; official records and the official status are
     * reserved to administrators (see DataAccess). Also enforced without the frontend.
     */
    public function authorize(): bool
    {
        $record = collect($this->route()?->parameters() ?? [])->first(fn (mixed $parameter): bool => $parameter instanceof AdministrativeArea);
        $reason = DataAccess::denialReason($this->user(), $record, $this->input('data_status'));
        $this->denialReason = $reason ?? $this->denialReason;

        return $reason === null;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException($this->denialReason);
    }

    /**
     * @return array<string, array<int, ValidationRule|string|object>>
     */
    public function rules(): array
    {
        $level = $this->level();
        $presence = $this->ignoredId() === null ? 'required' : 'sometimes';

        $rules = [
            'name' => [$presence, 'string', 'max:150'],
            'code' => [
                $presence, 'string', 'max:50', 'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique($level->table(), 'code')->ignore($this->ignoredId()),
            ],
            'description' => ['nullable', 'string', 'max:5000'],
            'data_status' => ['sometimes', Rule::enum(DataStatus::class)],
            // An official area must cite its source.
            'source' => ['nullable', 'string', 'max:255', 'required_if:data_status,'.DataStatus::Official->value],
            // Absent = unchanged; null = no geometry ("missing geographic data").
            'geometry' => ['nullable', 'array', new ValidGeometry],
        ];

        if ($parent = $level->parent()) {
            $rules[$level->parentKey()] = [$presence, 'integer', Rule::exists($parent->table(), 'id')];
        }

        return $rules;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'code.regex' => 'Le code ne peut contenir que des lettres, chiffres, tirets et soulignés.',
            'code.unique' => 'Ce code est déjà utilisé.',
            'source.required_if' => 'Une donnée officielle doit indiquer sa source.',
        ];
    }
}
