<?php

namespace App\Modules\ContestCore\Models;

use App\Modules\ContestTerritory\Models\Sector;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Sector reserved by a team or by a participant alone.
 *
 * @property int $id
 * @property int $sector_id
 * @property int|null $team_id
 * @property int|null $participant_id
 * @property int $places
 * @property int|null $reserved_by
 */
class ContestReservation extends Model
{
    protected $guarded = ['id'];

    /** @return BelongsTo<Sector, $this> */
    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'sector_id');
    }
}
