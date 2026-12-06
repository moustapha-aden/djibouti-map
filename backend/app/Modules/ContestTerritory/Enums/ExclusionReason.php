<?php

namespace App\Modules\ContestTerritory\Enums;

enum ExclusionReason: string
{
    case Airport = 'airport';
    case Port = 'port';
    case Military = 'military';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Airport => 'Aéroport',
            self::Port => 'Port',
            self::Military => 'Site militaire',
            self::Other => 'Autre zone sensible',
        };
    }
}
