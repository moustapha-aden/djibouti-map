<?php

namespace App\Modules\Addressing\Http\Requests;

use App\Modules\Addressing\Enums\StreetStatus;
use App\Modules\Addressing\Models\Street;
use App\Modules\Addressing\Services\LineGeometryValidator;
use App\Modules\Addressing\Support\AddressingAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Creation (POST) and update (PUT/PATCH) of a street.
 */
class StreetRequest extends FormRequest
{
    private string $denialReason = AddressingAccess::STREET_NO_PERMISSION;

    private function street(): ?Street
    {
        $street = $this->route('street');

        return $street instanceof Street ? $street : null;
    }

    public function authorize(): bool
    {
        $reason = AddressingAccess::streetDenial($this->user(), $this->street(), $this->input('status'));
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
        $presence = $this->street() === null ? 'required' : 'sometimes';

        return [
            'name' => [$presence, 'string', 'max:200'],
            'code' => [$presence, 'string', 'max:50', 'regex:/^[A-Za-z0-9_-]+$/', Rule::unique('streets', 'code')->ignore($this->street()?->id)],
            'description' => ['nullable', 'string', 'max:5000'],
            'status' => ['sometimes', Rule::enum(StreetStatus::class)],
            // The commune's decision must be cited for a validated name.
            'source' => ['nullable', 'string', 'max:255', 'required_if:status,'.StreetStatus::Validated->value],
            // Absent = unchanged; null = no geometry. Drawn by hand or from a GeoJSON file, never guessed.
            'geometry' => ['nullable', 'array'],
        ];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($this->input('geometry') === null) {
                    return;
                }
                foreach (app(LineGeometryValidator::class)->validate($this->input('geometry')) as $message) {
                    $validator->errors()->add('geometry', $message);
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
            'code.regex' => 'Le code ne peut contenir que des lettres, chiffres, tirets et soulignés.',
            'code.unique' => 'Ce code de rue est déjà utilisé.',
            'source.required_if' => 'Indiquez la décision communale (référence, date) qui valide ce nom de rue.',
        ];
    }
}
