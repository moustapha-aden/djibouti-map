<?php

namespace App\Modules\ContestCore\Enums;

/** Why an SMS code is sent. */
enum OtpPurpose: string
{
    case Login = 'login';
    case GuardianConsent = 'guardian_consent';

    /** Text of the SMS (French, short: one SMS). */
    public function message(string $code): string
    {
        return match ($this) {
            self::Login => "Ma ville, mon patrimoine : votre code de connexion est {$code}. Il expire dans 5 minutes.",
            self::GuardianConsent => "Ma ville, mon patrimoine : votre enfant s'inscrit au concours photo. Pour l'autoriser, donnez-lui ce code : {$code} (valable 5 minutes).",
        };
    }
}
