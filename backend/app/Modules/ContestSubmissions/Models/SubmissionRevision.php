<?php

namespace App\Modules\ContestSubmissions\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One shot of a submission: photo, position, and the checks computed at reception.
 *
 * @property int $id
 * @property int $submission_id
 * @property int $revision
 * @property string|null $photo_path
 * @property string|null $thumbnail_path
 * @property string|null $photo_sha256
 * @property string|null $accuracy_m
 * @property Carbon $captured_at
 * @property Carbon $received_at
 * @property int|null $sector_version_id
 * @property string|null $distance_to_sector_m
 * @property bool $in_excluded_zone
 */
class SubmissionRevision extends Model
{
    public $timestamps = false;

    protected $table = 'contest_submission_revisions';

    protected $guarded = ['id'];

    /** Position is read through ST_X / ST_Y, never as raw WKB. */
    protected $hidden = ['location'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'captured_at' => 'datetime',
            'received_at' => 'datetime',
            'in_excluded_zone' => 'boolean',
        ];
    }

    /** @return BelongsTo<Submission, $this> */
    public function submission(): BelongsTo
    {
        return $this->belongsTo(Submission::class, 'submission_id');
    }
}
