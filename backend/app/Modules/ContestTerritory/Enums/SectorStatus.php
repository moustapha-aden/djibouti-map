<?php

namespace App\Modules\ContestTerritory\Enums;

/**
 * Lifecycle of a sector: draft → pending_commune → published. Only published sectors are
 * public and bookable. A sector moves one step at a time, forward or back.
 */
enum SectorStatus: string
{
    case Draft = 'draft';
    case PendingCommune = 'pending_commune';
    case Published = 'published';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Brouillon',
            self::PendingCommune => 'En attente de la commune',
            self::Published => 'Publié',
        };
    }

    private function rank(): int
    {
        return match ($this) {
            self::Draft => 0,
            self::PendingCommune => 1,
            self::Published => 2,
        };
    }

    public function canMoveTo(self $next): bool
    {
        return abs($this->rank() - $next->rank()) === 1;
    }
}
