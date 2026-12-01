<?php

namespace App\Modules\Neighborhoods\Http\Requests;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Http\Requests\AdministrativeAreaRequest;

class StoreNeighborhoodRequest extends AdministrativeAreaRequest
{
    protected function level(): GeoLevel
    {
        return GeoLevel::Neighborhood;
    }

    protected function ignoredId(): ?int
    {
        return null;
    }
}
