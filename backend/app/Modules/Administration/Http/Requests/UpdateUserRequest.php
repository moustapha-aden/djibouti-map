<?php

namespace App\Modules\Administration\Http\Requests;

use App\Models\User;
use App\Modules\Users\Enums\Permission;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Role and activation of an account, changed by an administrator.
 * An administrator can never demote or deactivate themself (no lock-out:
 * the acting administrator always remains).
 */
class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(Permission::ManageUsers) ?? false;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'role' => ['sometimes', Rule::enum(UserRole::class)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var User $target */
                $target = $this->route('user');
                if ($target->id !== $this->user()?->id) {
                    return;
                }
                if ($this->has('role') && $this->input('role') !== UserRole::Admin->value) {
                    $validator->errors()->add('role', 'Vous ne pouvez pas retirer votre propre rôle d\'administrateur.');
                }
                if ($this->has('is_active') && ! $this->boolean('is_active')) {
                    $validator->errors()->add('is_active', 'Vous ne pouvez pas désactiver votre propre compte.');
                }
            },
        ];
    }
}
