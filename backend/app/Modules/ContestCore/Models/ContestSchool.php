<?php

namespace App\Modules\ContestCore\Models;

use App\Modules\Districts\Models\District;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Database\Factories\ContestSchoolFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * School of the contest. `location` (optional point) is written by ContestSchoolService.
 *
 * @property int $id
 * @property string $name
 * @property int $city_id
 * @property int|null $district_id
 * @property int|null $facility_id
 * @property string|null $source
 */
#[Fillable(['name', 'city_id', 'district_id', 'facility_id', 'source'])]
#[Hidden(['location'])]
#[UseFactory(ContestSchoolFactory::class)]
class ContestSchool extends Model
{
    use HasFactory;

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

    /** @return BelongsTo<Facility, $this> */
    public function facility(): BelongsTo
    {
        return $this->belongsTo(Facility::class);
    }
}
