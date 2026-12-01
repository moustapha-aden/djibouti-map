<?php

namespace App\Modules\Regions\Services;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\AdministrativeAreaService;

/**
 * CRUD of regions (see AdministrativeAreaService for the shared rules:
 * geometry validation, MultiPolygon normalisation, deletion guard).
 */
class RegionService extends AdministrativeAreaService
{
    public function level(): GeoLevel
    {
        return GeoLevel::Region;
    }
}
