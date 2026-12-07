<?php

namespace App\Modules\ContestSubmissions\Models;

use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestJudging\Models\Score;
use App\Modules\ContestSubmissions\Enums\LocalLanguage;
use App\Modules\ContestSubmissions\Enums\PeopleDeclaration;
use App\Modules\ContestSubmissions\Enums\RefusalReason;
use App\Modules\ContestSubmissions\Enums\SubmissionCategory;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Neighborhoods\Models\Neighborhood;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * A photo of the contest and its record (title, story…), kept through corrections.
 *
 * @property int $id
 * @property string $client_uuid
 * @property int $participant_id
 * @property int|null $team_id
 * @property int|null $commune_id
 * @property int|null $neighborhood_id
 * @property SubmissionCategory $category
 * @property string $title
 * @property string|null $local_name
 * @property LocalLanguage|null $local_language
 * @property string $story
 * @property PeopleDeclaration $people_declaration
 * @property SubmissionStatus $status
 * @property RefusalReason|null $refusal_reason
 * @property int $current_revision
 * @property string|null $withdrawn_reason
 * @property Carbon|null $withdrawn_at
 * @property Carbon|null $created_at
 */
class Submission extends Model
{
    protected $table = 'contest_submissions';

    protected $guarded = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => SubmissionCategory::class,
            'local_language' => LocalLanguage::class,
            'people_declaration' => PeopleDeclaration::class,
            'status' => SubmissionStatus::class,
            'refusal_reason' => RefusalReason::class,
            'withdrawn_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<ContestParticipant, $this> */
    public function participant(): BelongsTo
    {
        return $this->belongsTo(ContestParticipant::class, 'participant_id');
    }

    /** @return BelongsTo<ContestTeam, $this> */
    public function team(): BelongsTo
    {
        return $this->belongsTo(ContestTeam::class, 'team_id');
    }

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

    /** @return HasMany<SubmissionRevision, $this> */
    public function revisions(): HasMany
    {
        return $this->hasMany(SubmissionRevision::class, 'submission_id');
    }

    /**
     * The current shot: revisions are only ever added, so it is the highest one.
     *
     * @return HasOne<SubmissionRevision, $this>
     */
    public function currentRevision(): HasOne
    {
        return $this->hasOne(SubmissionRevision::class, 'submission_id')->latestOfMany('revision');
    }

    /** @return HasMany<SubmissionDecision, $this> */
    public function decisions(): HasMany
    {
        return $this->hasMany(SubmissionDecision::class, 'submission_id');
    }

    /**
     * Last moderation decision (reason and message shown to the author).
     *
     * @return HasOne<SubmissionDecision, $this>
     */
    public function latestDecision(): HasOne
    {
        return $this->hasOne(SubmissionDecision::class, 'submission_id')->latestOfMany();
    }

    /** @return HasMany<Score, $this> */
    public function scores(): HasMany
    {
        return $this->hasMany(Score::class, 'submission_id');
    }

    /** Journal label: no author information. */
    public function journalLabel(): string
    {
        return "Photo #{$this->id} « {$this->title} »";
    }
}
