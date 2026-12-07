<?php

namespace App\Modules\ContestJudging\Http\Resources;

use App\Modules\ContestJudging\Models\Score;
use App\Modules\ContestSubmissions\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A photo as the jury sees it: nothing at all about its author, not even the pseudonym
 * (plan, section 4.6), and only the juror's own score sheet.
 *
 * @mixin Submission
 */
class JuryPhotoResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $revision = $this->currentRevision;
        $hasPhoto = $revision?->photo_path !== null;
        /** @var Score|null $mine */
        $mine = $this->relationLoaded('scores') ? $this->scores->first() : null;

        return [
            'id' => $this->id,
            'category' => $this->category->value,
            'category_label' => $this->category->label(),
            'title' => $this->title,
            'local_name' => $this->local_name,
            'local_language_label' => $this->local_language?->label(),
            'story' => $this->story,
            'commune' => $this->commune?->journalLabel(),
            'neighborhood' => $this->neighborhood?->name,
            'position' => isset($this->longitude, $this->latitude) ? [(float) $this->longitude, (float) $this->latitude] : null,
            'photo_url' => $hasPhoto ? route('api.v1.contest.judging.photo', ['submission' => $this->id]) : null,
            'thumbnail_url' => $hasPhoto && $revision->thumbnail_path !== null ? route('api.v1.contest.judging.photo', ['submission' => $this->id, 'size' => 'thumb']) : null,
            'my_score' => $mine === null ? null : [
                'photo_quality' => $mine->photo_quality,
                'heritage_interest' => $mine->heritage_interest,
                'story_quality' => $mine->story_quality,
                'total' => $mine->total,
                'updated_at' => $mine->updated_at?->toIso8601String(),
            ],
        ];
    }
}
