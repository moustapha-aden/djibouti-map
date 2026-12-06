<?php

namespace App\Modules\ContestCore\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $team_id
 * @property int $participant_id
 * @property Carbon $joined_at
 */
class ContestTeamMember extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['joined_at' => 'datetime'];
    }

    /** @return BelongsTo<ContestTeam, $this> */
    public function team(): BelongsTo
    {
        return $this->belongsTo(ContestTeam::class, 'team_id');
    }

    /** @return BelongsTo<ContestParticipant, $this> */
    public function participant(): BelongsTo
    {
        return $this->belongsTo(ContestParticipant::class, 'participant_id');
    }
}
