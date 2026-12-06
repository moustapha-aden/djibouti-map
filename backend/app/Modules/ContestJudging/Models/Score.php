<?php

namespace App\Modules\ContestJudging\Models;

use App\Models\User;
use App\Modules\ContestSubmissions\Models\Submission;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Score sheet of one juror for one photo (marks 0–10, total out of 30 computed by the database).
 *
 * @property int $id
 * @property int $submission_id
 * @property int $juror_id
 * @property int $photo_quality
 * @property int $heritage_interest
 * @property int $story_quality
 * @property int $total
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class Score extends Model
{
    protected $table = 'contest_scores';

    protected $guarded = ['id', 'total'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'photo_quality' => 'integer',
            'heritage_interest' => 'integer',
            'story_quality' => 'integer',
            'total' => 'integer',
        ];
    }

    /** @return BelongsTo<Submission, $this> */
    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class, 'submission_id');
    }

    /** @return BelongsTo<User, $this> */
    public function juror(): BelongsTo
    {
        return $this->belongsTo(User::class, 'juror_id');
    }
}
