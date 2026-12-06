<?php

namespace App\Modules\Administration\Http\Requests;

use App\Modules\Users\Enums\Permission;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * Account created by an administrator (no public registration). The administrator chooses
 * the role and an initial password, which the user then changes in "Mon compte".
 */
class StoreUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ManageUsers) ?? false;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'email' => Str::lower(trim((string) $this->input('email'))),
        ]);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')],
            'role' => ['required', Rule::enum(UserRole::class)->only(UserRole::staffRoles())],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
            // A contest referent belongs to one school: they validate its pupils' parental consents.
            'school_id' => ['nullable', 'required_if:role,referent', 'integer', Rule::exists('contest_schools', 'id')],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.unique' => 'Un compte existe déjà avec cette adresse e-mail.',
        ];
    }
}
