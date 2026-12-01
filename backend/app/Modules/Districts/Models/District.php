<?php

namespace App\Modules\Districts\Models;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Models\AdministrativeArea;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;
use Database\Factories\DistrictFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $region_id
 */
#[Fillable(['name', 'code', 'description', 'data_status', 'source', 'region_id'])]
#[UseFactory(DistrictFactory::class)]
class District extends AdministrativeArea
{
    public static function level(): GeoLevel
    {
        return GeoLevel::District;
    }

    /**
     * @return BelongsTo<Region, $this>
     */
    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    /**
     * @return HasMany<Neighborhood, $this>
     */
    public function neighborhoods(): HasMany
    {
        return $this->hasMany(Neighborhood::class);
    }
}
