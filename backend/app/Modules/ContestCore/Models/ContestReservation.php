<?php

namespace App\Modules\ContestCore\Models;

use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Neighborhoods\Models\Neighborhood;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Commune reserved by a team or by a participant alone.
 *
 * @property int $id
 * @property int $commune_id
 * @property int|null $neighborhood_id
 * @property int|null $team_id
 * @property int|null $participant_id
 * @property int $places
 * @property int|null $reserved_by
 */
class ContestReservation extends Model
{
    protected $guarded = ['id'];

    /** @return BelongsTo<ContestCommune, $this> */
    public function commune(): BelongsTo
    {
        return $this->belongsTo(ContestCommune::class, 'commune_id');
    }

    /** @return BelongsTo<Neighborhood, $this> */
    public function neighborhood(): BelongsTo
    {
        return $this->belongsTo(Neighborhood::class);
    }
}
