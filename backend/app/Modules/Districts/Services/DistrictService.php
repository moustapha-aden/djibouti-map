<?php

namespace App\Modules\Districts\Services;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\AdministrativeAreaService;

/**
 * CRUD of districts (see AdministrativeAreaService for the shared rules:
 * geometry validation, MultiPolygon normalisation, deletion guard).
 */
class DistrictService extends AdministrativeAreaService
{
    public function level(): GeoLevel
    {
        return GeoLevel::District;
    }
}
