<?php

namespace App\Modules\ContestCore\Enums;

/** How a parental consent was given. */
enum GuardianConsentMethod: string
{
    /** Code sent by SMS to the parent and typed by the young participant. */
    case Sms = 'sms';
    /** Checked by the referent of the participant's school. */
    case Referent = 'referent';
    /** Checked by a contest administrator. */
    case Admin = 'admin';

    public function label(): string
    {
        return match ($this) {
            self::Sms => 'Code SMS du parent',
            self::Referent => 'Validée par le référent',
            self::Admin => 'Validée par l\'administration',
        };
    }
}
