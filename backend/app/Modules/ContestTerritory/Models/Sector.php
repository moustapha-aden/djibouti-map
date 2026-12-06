<?php

namespace App\Modules\ContestTerritory\Models;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Enums\SectorStatus;
use App\Modules\Districts\Models\District;
use Database\Factories\SectorFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Contest sector (working zone drawn by a cartographer). The `geometry` column is written
 * by SectorService and read as GeoJSON through SectorService::geometryOf().
 *
 * @property int $id
 * @property string $code
 * @property string $name
 * @property int $city_id
 * @property int|null $district_id
 * @property int $capacity
 * @property SectorStatus $status
 * @property int $version
 * @property int|null $created_by
 * @property int|null $updated_by
 */
#[Fillable(['code', 'name', 'city_id', 'district_id', 'capacity'])]
#[Hidden(['geometry'])]
#[UseFactory(SectorFactory::class)]
class Sector extends Model
{
    use HasFactory;

    protected $table = 'contest_sectors';

    /**
     * @var array<string, mixed>
     */
    protected $attributes = ['status' => 'draft', 'version' => 1];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['status' => SectorStatus::class, 'capacity' => 'integer', 'version' => 'integer'];
    }

    /** @return BelongsTo<ContestCity, $this> */
    public function city(): BelongsTo
    {
        return $this->belongsTo(ContestCity::class, 'city_id');
    }

    /** @return BelongsTo<District, $this> */
    public function district(): BelongsTo
    {
        return $this->belongsTo(District::class);
    }

    /** @return HasMany<SectorVersion, $this> */
    public function versions(): HasMany
    {
        return $this->hasMany(SectorVersion::class)->orderByDesc('version');
    }
}
