<?php

namespace App\Modules\Users\Enums;

enum UserRole: string
{
    case Admin = 'admin';
    case Manager = 'manager';
    case Agent = 'agent';
    case Viewer = 'viewer';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'Administrateur',
            self::Manager => 'Gestionnaire géographique',
            self::Agent => 'Agent de terrain',
            self::Viewer => 'Lecteur',
        };
    }

    /**
     * @return list<Permission>
     */
    public function permissions(): array
    {
        return match ($this) {
            self::Admin => Permission::cases(),
            self::Manager => [Permission::ManageGeography, Permission::CollectAddresses, Permission::ValidateAddresses],
            self::Agent => [Permission::CollectAddresses],
            self::Viewer => [],
        };
    }

    public function allows(Permission $permission): bool
    {
        return in_array($permission, $this->permissions(), true);
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $role): string => $role->value, self::cases());
    }
}
