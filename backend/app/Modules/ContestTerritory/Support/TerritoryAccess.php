<?php

namespace App\Modules\ContestTerritory\Support;

use App\Models\User;
use App\Modules\Users\Enums\Permission;

/**
 * Who sees what of the contest territory.
 * - Published sectors are public (participants choose and book them).
 * - Draft / pending sectors and the excluded zones (outlines of airports, ports, military
 *   sites) are shown to the contest staff only: cartographers, moderators, pilots, administrators.
 */
final class TerritoryAccess
{
    public static function canSeeAll(?User $user): bool
    {
        if ($user === null) {
            return false;
        }

        foreach ([Permission::ContestMap, Permission::ContestModerate, Permission::ContestMonitor, Permission::ContestAdminister] as $permission) {
            if ($user->hasPermission($permission)) {
                return true;
            }
        }

        return false;
    }
}
