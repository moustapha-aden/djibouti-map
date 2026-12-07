<?php

namespace App\Modules\ContestCore\Models;

use App\Modules\ContestSubmissions\Models\Submission;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * Team of participants of one city, joined with its invitation code.
 *
 * @property int $id
 * @property string $name
 * @property string $invite_code
 * @property int $city_id
 * @property int|null $school_id
 * @property int|null $created_by
 * @property Carbon|null $dissolved_at
 */
class ContestTeam extends Model
{
    protected $guarded = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['dissolved_at' => 'datetime'];
    }

    /** @return HasMany<ContestTeamMember, $this> */
    public function members(): HasMany
    {
        return $this->hasMany(ContestTeamMember::class, 'team_id');
    }

    /** @return HasOne<ContestReservation, $this> */
    public function reservation(): HasOne
    {
        return $this->hasOne(ContestReservation::class, 'team_id');
    }

    /** @return BelongsTo<ContestSchool, $this> */
    public function school(): BelongsTo
    {
        return $this->belongsTo(ContestSchool::class, 'school_id');
    }

    /**
     * @param  Builder<ContestTeam>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('dissolved_at');
    }

    public function journalLabel(): string
    {
        return "{$this->name} ({$this->invite_code})";
    }

    /** @return HasMany<Submission, $this> */
    public function submissions(): HasMany
    {
        return $this->hasMany(Submission::class, 'team_id');
    }
}
