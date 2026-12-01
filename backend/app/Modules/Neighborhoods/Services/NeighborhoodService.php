<?php

namespace App\Modules\Neighborhoods\Services;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\AdministrativeAreaService;

/**
 * CRUD of neighborhoods (see AdministrativeAreaService for the shared rules:
 * geometry validation, MultiPolygon normalisation, deletion guard).
 */
class NeighborhoodService extends AdministrativeAreaService
{
    public function level(): GeoLevel
    {
        return GeoLevel::Neighborhood;
    }
}
