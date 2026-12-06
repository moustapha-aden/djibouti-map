<?php

namespace App\Modules\ContestTerritory\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One saved outline of a sector (history; inserted by SectorService only).
 *
 * @property int $id
 * @property int $sector_id
 * @property int $version
 * @property int|null $created_by
 * @property Carbon $created_at
 */
#[Hidden(['geometry'])]
class SectorVersion extends Model
{
    protected $table = 'contest_sector_versions';

    public const UPDATED_AT = null;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['version' => 'integer', 'created_at' => 'datetime'];
    }

    /** @return BelongsTo<Sector, $this> */
    public function sector(): BelongsTo
    {
        return $this->belongsTo(Sector::class);
    }

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
