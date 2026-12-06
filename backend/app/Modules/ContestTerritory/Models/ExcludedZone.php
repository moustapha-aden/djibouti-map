<?php

namespace App\Modules\ContestTerritory\Models;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Enums\ExclusionReason;
use Database\Factories\ExcludedZoneFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Zone where any photo is refused (airport, port, military site…). `geometry` is written by
 * ExcludedZoneService.
 *
 * @property int $id
 * @property string $name
 * @property ExclusionReason $reason
 * @property int|null $city_id
 */
#[Fillable(['name', 'reason', 'city_id'])]
#[Hidden(['geometry'])]
#[UseFactory(ExcludedZoneFactory::class)]
class ExcludedZone extends Model
{
    use HasFactory;

    protected $table = 'contest_excluded_zones';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['reason' => ExclusionReason::class];
    }

    /** @return BelongsTo<ContestCity, $this> */
    public function city(): BelongsTo
    {
        return $this->belongsTo(ContestCity::class, 'city_id');
    }
}
