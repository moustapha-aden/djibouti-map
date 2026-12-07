<?php

namespace App\Modules\ContestCore\Models;

use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use Database\Factories\ContestCityFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * City of the contest = one region of the map, with the contest's display name and the
 * opening of registrations. Its communes are the districts of the region.
 *
 * @property int $id
 * @property int $region_id
 * @property string $display_name
 * @property bool $registration_open
 */
#[Fillable(['region_id', 'display_name', 'registration_open'])]
#[UseFactory(ContestCityFactory::class)]
class ContestCity extends Model
{
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['registration_open' => 'boolean'];
    }

    /** @return BelongsTo<Region, $this> */
    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    /** @return HasMany<District, $this> */
    public function communes(): HasMany
    {
        return $this->hasMany(District::class, 'region_id', 'region_id');
    }

    /** @return HasMany<ContestSchool, $this> */
    public function schools(): HasMany
    {
        return $this->hasMany(ContestSchool::class, 'city_id');
    }

    /** @return HasMany<ContestCommune, $this> */
    public function contestCommunes(): HasMany
    {
        return $this->hasMany(ContestCommune::class, 'city_id');
    }

    public function journalLabel(): string
    {
        return $this->display_name;
    }
}
