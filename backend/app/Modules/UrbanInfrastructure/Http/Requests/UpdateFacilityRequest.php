<?php

namespace App\Modules\UrbanInfrastructure\Http\Requests;

class UpdateFacilityRequest extends FacilityRequest
{
    protected function isCreation(): bool
    {
        return false;
    }
}
