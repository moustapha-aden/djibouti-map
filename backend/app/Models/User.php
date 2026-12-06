<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\Users\Enums\Permission;
use App\Modules\Users\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;

/**
 * `role` and `is_active` are deliberately NOT mass assignable: only an administrator
 * (or the users:create-admin command) changes them, explicitly.
 *
 * @property int $id
 * @property string $name
 * @property string|null $email Null for contest participants (phone + SMS code).
 * @property string|null $phone E.164, e.g. +25377123456; never mass assignable.
 * @property int|null $school_id School of a contest referent; never mass assignable.
 * @property UserRole $role
 * @property bool $is_active
 * @property Carbon|null $last_login_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'role' => 'pilot',
        'is_active' => true,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => UserRole::class,
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
            'last_login_at' => 'datetime',
        ];
    }

    /** @return HasOne<ContestParticipant, $this> */
    public function participant(): HasOne
    {
        return $this->hasOne(ContestParticipant::class);
    }

    /** @return BelongsTo<ContestSchool, $this> */
    public function school(): BelongsTo
    {
        return $this->belongsTo(ContestSchool::class, 'school_id');
    }

    /** Active account whose role grants the permission. */
    public function hasPermission(Permission $permission): bool
    {
        return $this->is_active && $this->role->allows($permission);
    }

    /** "Nom <email>" (or "Nom <phone>" for a participant): snapshot kept in the activity journal. */
    public function auditLabel(): string
    {
        return "{$this->name} <".($this->email ?? $this->phone).'>';
    }
}
