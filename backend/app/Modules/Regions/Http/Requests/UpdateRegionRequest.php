<?php

namespace App\Modules\Regions\Http\Requests;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Http\Requests\AdministrativeAreaRequest;

class UpdateRegionRequest extends AdministrativeAreaRequest
{
    protected function level(): GeoLevel
    {
        return GeoLevel::Region;
    }

    protected function ignoredId(): ?int
    {
        return $this->route('region')?->id;
    }
}
