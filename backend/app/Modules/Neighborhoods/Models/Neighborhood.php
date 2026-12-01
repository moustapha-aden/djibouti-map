<?php

namespace App\Modules\Neighborhoods\Models;

use App\Modules\Districts\Models\District;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Models\AdministrativeArea;
use Database\Factories\NeighborhoodFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $district_id
 */
#[Fillable(['name', 'code', 'description', 'data_status', 'source', 'district_id'])]
#[UseFactory(NeighborhoodFactory::class)]
class Neighborhood extends AdministrativeArea
{
    public static function level(): GeoLevel
    {
        return GeoLevel::Neighborhood;
    }

    /**
     * @return BelongsTo<District, $this>
     */
    public function district(): BelongsTo
    {
        return $this->belongsTo(District::class);
    }
}
