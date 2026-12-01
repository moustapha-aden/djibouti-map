<?php

namespace App\Modules\Districts\Http\Requests;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Http\Requests\AdministrativeAreaRequest;

class UpdateDistrictRequest extends AdministrativeAreaRequest
{
    protected function level(): GeoLevel
    {
        return GeoLevel::District;
    }

    protected function ignoredId(): ?int
    {
        return $this->route('district')?->id;
    }
}
