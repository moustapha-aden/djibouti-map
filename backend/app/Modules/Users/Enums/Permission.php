<?php

namespace App\Modules\Users\Enums;

/**
 * Abilities checked by the backend (Gate). The frontend only mirrors them to hide
 * controls: hiding a button is never the protection.
 */
enum Permission: string
{
    /** Create, update, delete and import regions, districts, neighborhoods, facilities and streets. */
    case ManageGeography = 'manage-geography';

    /** Give or keep the "official" / "validated" status (and edit or delete such records). */
    case CertifyData = 'certify-data';

    /** Survey addresses in the field: propose new ones, correct one's own proposals. */
    case CollectAddresses = 'collect-addresses';

    /** Validate or reject proposed addresses, correct or delete any address. */
    case ValidateAddresses = 'validate-addresses';

    /** Create accounts, change their role, activate or deactivate them. */
    case ManageUsers = 'manage-users';

    /** Read the activity journal. */
    case ViewAuditLogs = 'view-audit-logs';
}
