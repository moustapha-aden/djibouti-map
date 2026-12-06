<?php

namespace App\Modules\Addressing\Support;

use App\Models\User;
use App\Modules\Addressing\Enums\AddressStatus;
use App\Modules\Addressing\Enums\StreetStatus;
use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Models\Street;
use App\Modules\Users\Enums\Permission;

/**
 * Who may see and change streets and addresses. Returns the reason of a refusal, or null.
 *
 * - Streets: managers create and edit them; the commune's validation (status "validated")
 *   is recorded by administrators only, like the "official" status of areas.
 * - Addresses: field agents propose them and may correct or delete their own proposals
 *   until they are validated; managers validate, reject, edit or delete any address.
 *   Visitors only see validated addresses.
 */
final class AddressingAccess
{
    public const STREET_NO_PERMISSION = 'Votre rôle ne permet pas de modifier les rues.';

    public const STREET_VALIDATED_RECORD = 'Seul un administrateur peut modifier ou supprimer une rue validée par la commune.';

    public const STREET_VALIDATED_STATUS = 'Seul un administrateur peut enregistrer la validation communale d\'une rue.';

    public const ADDRESS_NOT_OWNER = 'Vous ne pouvez modifier que vos propres adresses non encore validées.';

    public static function streetDenial(?User $user, ?Street $street = null, mixed $requestedStatus = null): ?string
    {
        if ($user === null || ! $user->hasPermission(Permission::ManageGeography)) {
            return self::STREET_NO_PERMISSION;
        }
        $canCertify = $user->hasPermission(Permission::CertifyData);
        if ($street !== null && $street->status === StreetStatus::Validated && ! $canCertify) {
            return self::STREET_VALIDATED_RECORD;
        }
        if ($requestedStatus === StreetStatus::Validated->value && ! $canCertify) {
            return self::STREET_VALIDATED_STATUS;
        }

        return null;
    }

    public static function canValidate(?User $user): bool
    {
        return $user?->hasPermission(Permission::ValidateAddresses) ?? false;
    }

    public static function isOwner(?User $user, Address $address): bool
    {
        return $user !== null && $user->hasPermission(Permission::CollectAddresses) && $address->surveyed_by === $user->id;
    }

    /** Validated addresses are public; proposals are visible to managers and to their author. */
    public static function canSee(?User $user, Address $address): bool
    {
        return $address->status === AddressStatus::Validated || self::canValidate($user) || self::isOwner($user, $address);
    }

    /** Photos show private houses: staff only (managers, or the agent who took them). */
    public static function canSeePhoto(?User $user, Address $address): bool
    {
        return self::canValidate($user) || self::isOwner($user, $address);
    }

    /** Edit or delete: managers always; the author only while the address is not validated. */
    public static function changeDenial(?User $user, Address $address): ?string
    {
        if (self::canValidate($user)) {
            return null;
        }

        return self::isOwner($user, $address) && $address->status !== AddressStatus::Validated ? null : self::ADDRESS_NOT_OWNER;
    }
}
