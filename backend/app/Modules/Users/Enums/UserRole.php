<?php

namespace App\Modules\Users\Enums;

enum UserRole: string
{
    case Admin = 'admin';
    case Agent = 'agent';

    /** Contest participant: logs in with a phone number and an SMS code, never a password. */
    case Participant = 'participant';
    case Referent = 'referent';
    case Moderator = 'moderator';
    case Juror = 'juror';

    /** Draws and manages the geographic data (areas, streets, facilities, addresses) and the contest communes. */
    case Cartographer = 'cartographer';

    /** Read-only follow-up (contest dashboard). */
    case Pilot = 'pilot';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'Administrateur',
            self::Agent => 'Agent de terrain',
            self::Participant => 'Participant',
            self::Referent => 'Référent d\'établissement',
            self::Moderator => 'Modérateur',
            self::Juror => 'Juré',
            self::Cartographer => 'Cartographe',
            self::Pilot => 'Pilote',
        };
    }

    /**
     * The administrator holds every permission except scoring (only jurors score the photos)
     * and taking part (only participant accounts, logged in by SMS, enter the contest).
     *
     * @return list<Permission>
     */
    public function permissions(): array
    {
        return match ($this) {
            self::Admin => array_values(array_filter(
                Permission::cases(),
                fn (Permission $permission): bool => ! in_array($permission, [Permission::ContestJudge, Permission::ContestParticipate], true),
            )),
            self::Agent => [Permission::CollectAddresses],
            self::Participant => [Permission::ContestParticipate],
            self::Referent => [Permission::ContestRefer],
            self::Moderator => [Permission::ContestModerate],
            self::Juror => [Permission::ContestJudge],
            self::Cartographer => [Permission::ManageGeography, Permission::CollectAddresses, Permission::ValidateAddresses, Permission::ContestMap],
            self::Pilot => [Permission::ContestMonitor],
        };
    }

    public function allows(Permission $permission): bool
    {
        return in_array($permission, $this->permissions(), true);
    }

    /** Roles that log in with an e-mail address and a password (every role but participant). */
    public function isStaff(): bool
    {
        return $this !== self::Participant;
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $role): string => $role->value, self::cases());
    }

    /**
     * Roles an administrator can give to an e-mail account. Participants are created by
     * their own SMS registration only.
     *
     * @return list<self>
     */
    public static function staffRoles(): array
    {
        return array_values(array_filter(self::cases(), fn (self $role): bool => $role->isStaff()));
    }
}
