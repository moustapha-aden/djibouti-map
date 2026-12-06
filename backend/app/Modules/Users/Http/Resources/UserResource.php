<?php

namespace App\Modules\Users\Http\Resources;

use App\Models\User;
use App\Modules\Users\Enums\Permission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Authenticated user as seen by the frontend. `permissions` is the single source
 * of truth the interface uses to show or hide controls (the API enforces them anyway).
 *
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            // School of a contest referent.
            'school' => $this->school_id !== null ? ['id' => $this->school_id, 'name' => $this->school?->name] : null,
            'role' => $this->role->value,
            'role_label' => $this->role->label(),
            'is_active' => $this->is_active,
            'must_change_password' => (bool) $this->must_change_password,
            'permissions' => collect(Permission::cases())
                ->mapWithKeys(fn (Permission $permission): array => [str_replace('-', '_', $permission->value) => $this->hasPermission($permission)])
                ->all(),
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
