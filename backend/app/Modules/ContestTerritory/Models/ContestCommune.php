<?php

namespace App\Modules\ContestTerritory\Models;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use Database\Factories\ContestCommuneFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Commune of a contest city, as the contest sees it: a district of the map plus the
 * contest's own settings (places, opening). The outline is the district's geometry, read
 * where it is stored, never copied.
 *
 * @property int $id
 * @property int $city_id
 * @property int $district_id
 * @property int $capacity
 * @property bool $is_open
 * @property int|null $updated_by
 */
#[Fillable(['city_id', 'district_id', 'capacity', 'is_open'])]
#[UseFactory(ContestCommuneFactory::class)]
class ContestCommune extends Model
{
    use HasFactory;

    protected $table = 'contest_communes';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['capacity' => 'integer', 'is_open' => 'boolean'];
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

    /** @return HasMany<Neighborhood, $this> */
    public function neighborhoods(): HasMany
    {
        return $this->hasMany(Neighborhood::class, 'district_id', 'district_id');
    }

    /** @return HasMany<ContestReservation, $this> */
    public function reservations(): HasMany
    {
        return $this->hasMany(ContestReservation::class, 'commune_id');
    }

    public function journalLabel(): string
    {
        return $this->district->name ?? "commune #{$this->id}";
    }
}
