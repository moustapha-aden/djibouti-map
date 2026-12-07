<?php

namespace App\Modules\ContestSubmissions\Http\Resources;

use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A photo as its author sees it (« Mes envois »).
 *
 * @mixin Submission
 */
class SubmissionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $revision = $this->currentRevision;
        $hasPhoto = $revision?->photo_path !== null;

        return [
            'id' => $this->id,
            'client_uuid' => $this->client_uuid,
            'category' => $this->category->value,
            'category_label' => $this->category->label(),
            'title' => $this->title,
            'local_name' => $this->local_name,
            'local_language' => $this->local_language?->value,
            'story' => $this->story,
            'people_declaration' => $this->people_declaration->value,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'refusal_reason' => $this->refusal_reason?->label(),
            'withdrawn_reason' => $this->withdrawn_reason,
            // Reason and message of the moderation, for a photo to correct or rejected.
            'moderation' => $this->when(
                $this->relationLoaded('latestDecision') && $this->latestDecision !== null && in_array($this->status, [SubmissionStatus::CorrectionRequested, SubmissionStatus::Rejected], true),
                fn (): array => [
                    'reason' => $this->latestDecision->reason_code?->label(),
                    'message' => $this->latestDecision->message,
                    'needs_new_photo' => (bool) $this->latestDecision->reason_code?->needsNewPhoto(),
                ],
                null,
            ),
            'commune' => $this->commune ? ['id' => $this->commune->id, 'name' => $this->commune->journalLabel()] : null,
            'neighborhood' => $this->neighborhood ? ['id' => $this->neighborhood->id, 'name' => $this->neighborhood->name] : null,
            'revision' => $this->current_revision,
            'captured_at' => $revision?->captured_at->toIso8601String(),
            'received_at' => $revision?->received_at->toIso8601String(),
            'accuracy_m' => $revision?->accuracy_m !== null ? (float) $revision->accuracy_m : null,
            'distance_to_commune_m' => $revision?->distance_to_commune_m !== null ? (float) $revision->distance_to_commune_m : null,
            'photo_url' => $hasPhoto ? route('api.v1.contest.submissions.photo', ['submission' => $this->id]) : null,
            'thumbnail_url' => $hasPhoto && $revision->thumbnail_path !== null ? route('api.v1.contest.submissions.photo', ['submission' => $this->id, 'size' => 'thumb']) : null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
