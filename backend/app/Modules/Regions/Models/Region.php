<?php

namespace App\Modules\Regions\Models;

use App\Modules\Districts\Models\District;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Models\AdministrativeArea;
use Database\Factories\RegionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'code', 'description', 'data_status', 'source'])]
#[UseFactory(RegionFactory::class)]
class Region extends AdministrativeArea
{
    public static function level(): GeoLevel
    {
        return GeoLevel::Region;
    }

    /**
     * @return HasMany<District, $this>
     */
    public function districts(): HasMany
    {
        return $this->hasMany(District::class);
    }
}
