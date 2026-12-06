<?php

namespace App\Modules\Users\Support;

use App\Models\User;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Users\Enums\Permission;
use Illuminate\Database\Eloquent\Model;

/**
 * Write rules on geographic data, shared by the form requests (create, update)
 * and the controllers (delete). Returns the reason of a refusal, or null.
 */
final class DataAccess
{
    public const NO_PERMISSION = 'Votre rôle ne permet pas de modifier les données géographiques.';

    public const OFFICIAL_RECORD = 'Seul un administrateur peut modifier ou supprimer une donnée officielle.';

    public const OFFICIAL_STATUS = 'Seul un administrateur peut attribuer le statut « officielle ».';

    public static function denialReason(?User $user, ?Model $record = null, mixed $requestedStatus = null): ?string
    {
        if ($user === null || ! $user->hasPermission(Permission::ManageGeography)) {
            return self::NO_PERMISSION;
        }

        $canCertify = $user->hasPermission(Permission::CertifyData);

        if ($record !== null && $record->getAttribute('data_status') === DataStatus::Official && ! $canCertify) {
            return self::OFFICIAL_RECORD;
        }

        if ($requestedStatus === DataStatus::Official->value && ! $canCertify) {
            return self::OFFICIAL_STATUS;
        }

        return null;
    }
}
