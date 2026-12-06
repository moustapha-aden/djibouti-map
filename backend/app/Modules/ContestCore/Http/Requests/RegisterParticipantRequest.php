<?php

namespace App\Modules\ContestCore\Http\Requests;

use App\Models\User;
use App\Modules\ContestCore\Services\ParticipantService;
use App\Modules\ContestCore\Support\PhoneNumber;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Registration form: identity, city (open ones only), school of that city, acceptance of the
 * rules and of the rights assignment, and the parent's number for a minor.
 */
class RegisterParticipantRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ContestParticipate) ?? false;
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'first_name' => ['required', 'string', 'min:2', 'max:100'],
            'last_name' => ['required', 'string', 'min:2', 'max:100'],
            'birth_date' => ['required', 'date_format:Y-m-d', 'before:today', 'after:1900-01-01'],
            'city_id' => ['required', 'integer', Rule::exists('contest_cities', 'id')->where('registration_open', true)],
            'school_id' => ['nullable', 'integer', Rule::exists('contest_schools', 'id')->where('city_id', (int) $this->input('city_id'))],
            'rules_accepted' => ['accepted'],
            'guardian_phone' => ['nullable', 'string', 'max:25'],
        ];
    }

    /**
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('birth_date') || ! $this->isMinor()) {
                    return;
                }
                $guardian = $this->guardianPhone();
                /** @var User $user */
                $user = $this->user();
                if ($guardian === null) {
                    $validator->errors()->add('guardian_phone', 'Vous êtes mineur : indiquez le numéro de mobile d\'un parent (8 chiffres commençant par 77).');
                } elseif ($guardian === $user->phone) {
                    $validator->errors()->add('guardian_phone', 'Le numéro du parent doit être différent du vôtre.');
                }
            },
        ];
    }

    public function isMinor(): bool
    {
        return app(ParticipantService::class)->isMinor(Carbon::parse((string) $this->input('birth_date')));
    }

    public function guardianPhone(): ?string
    {
        return PhoneNumber::normalize((string) $this->input('guardian_phone'));
    }

    /**
     * @return array{first_name: string, last_name: string, birth_date: string, city_id: int, school_id: int|null, guardian_phone: string|null}
     */
    public function registration(): array
    {
        return [
            'first_name' => trim((string) $this->validated('first_name')),
            'last_name' => trim((string) $this->validated('last_name')),
            'birth_date' => (string) $this->validated('birth_date'),
            'city_id' => (int) $this->validated('city_id'),
            'school_id' => $this->validated('school_id') !== null ? (int) $this->validated('school_id') : null,
            'guardian_phone' => $this->isMinor() ? $this->guardianPhone() : null,
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'city_id.exists' => 'Les inscriptions ne sont pas ouvertes dans cette ville.',
            'school_id.exists' => 'Cet établissement n\'est pas dans la ville choisie.',
            'rules_accepted.accepted' => 'Vous devez accepter le règlement et la cession de droits pour participer.',
            'birth_date.before' => 'La date de naissance doit être dans le passé.',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'first_name' => 'prénom',
            'last_name' => 'nom',
            'birth_date' => 'date de naissance',
            'city_id' => 'ville',
            'school_id' => 'établissement',
            'guardian_phone' => 'numéro du parent',
        ];
    }
}
