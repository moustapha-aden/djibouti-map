<?php

namespace App\Modules\UrbanInfrastructure\Http\Requests;

class StoreFacilityRequest extends FacilityRequest
{
    protected function isCreation(): bool
    {
        return true;
    }
}
