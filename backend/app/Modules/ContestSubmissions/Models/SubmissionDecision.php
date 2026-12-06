<?php

namespace App\Modules\ContestSubmissions\Models;

use App\Modules\ContestSubmissions\Enums\ModerationDecision;
use App\Modules\ContestSubmissions\Enums\ModerationReason;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Final decision of a moderator on one sending (submission + revision).
 *
 * @property int $id
 * @property int $submission_id
 * @property int $revision
 * @property int|null $moderator_id
 * @property ModerationDecision $decision
 * @property ModerationReason|null $reason_code
 * @property string|null $message
 * @property Carbon $created_at
 */
class SubmissionDecision extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'contest_moderation_decisions';

    protected $guarded = ['id'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'decision' => ModerationDecision::class,
            'reason_code' => ModerationReason::class,
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Submission, $this> */
    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class, 'submission_id');
    }
}
