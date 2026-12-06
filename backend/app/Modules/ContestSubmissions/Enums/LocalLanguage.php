<?php

namespace App\Modules\ContestSubmissions\Enums;

/** Language of the local name of a place. */
enum LocalLanguage: string
{
    case Somali = 'so';
    case Afar = 'aa';
    case Arabic = 'ar';
    case French = 'fr';

    public function label(): string
    {
        return match ($this) {
            self::Somali => 'Somali',
            self::Afar => 'Afar',
            self::Arabic => 'Arabe',
            self::French => 'Français',
        };
    }
}
