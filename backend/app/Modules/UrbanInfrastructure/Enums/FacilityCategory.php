<?php

namespace App\Modules\UrbanInfrastructure\Enums;

enum FacilityCategory: string
{
    case Education = 'education';
    case Health = 'health';
    case Administration = 'administration';
    case Security = 'security';
    case Worship = 'worship';
    case Transport = 'transport';
    case Utilities = 'utilities';
    case SportCulture = 'sport_culture';

    public function label(): string
    {
        return match ($this) {
            self::Education => 'Éducation',
            self::Health => 'Santé',
            self::Administration => 'Administration',
            self::Security => 'Sécurité',
            self::Worship => 'Lieux de culte',
            self::Transport => 'Transport',
            self::Utilities => 'Eau et énergie',
            self::SportCulture => 'Sport et culture',
        };
    }
}
