<?php

namespace App\Modules\ContestCore\Enums;

/** Parental consent of a participant: required under the age of majority. */
enum GuardianConsentStatus: string
{
    case NotRequired = 'not_required';
    case Pending = 'pending';
    case Approved = 'approved';

    public function label(): string
    {
        return match ($this) {
            self::NotRequired => 'Non requise (majeur)',
            self::Pending => 'En attente',
            self::Approved => 'Accordée',
        };
    }

    /** A participant may reserve a commune (and later send photos) only when true. */
    public function allowsParticipation(): bool
    {
        return $this !== self::Pending;
    }
}
