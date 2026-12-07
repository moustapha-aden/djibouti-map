<?php

namespace App\Modules\ContestSubmissions\Http\Resources;

use App\Modules\ContestSubmissions\Models\Submission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A photo as the administrators see it in the photo library: with its author (name, pseudonym,
 * school, team), its status and its average score. Never shown to moderators or jurors.
 *
 * @mixin Submission
 */
class AdminSubmissionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $revision = $this->currentRevision;
        $hasPhoto = $revision?->photo_path !== null;
        $participant = $this->participant;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'category' => $this->category->value,
            'category_label' => $this->category->label(),
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'refusal_reason' => $this->refusal_reason?->label(),
            'withdrawn_reason' => $this->withdrawn_reason,
            'city' => $this->commune?->city?->display_name,
            'commune' => $this->commune?->journalLabel(),
            'neighborhood' => $this->neighborhood?->name,
            'author' => $participant ? [
                'participant_id' => $participant->id,
                'name' => $participant->fullName(),
                'pseudonym' => $participant->pseudonym,
                'minor' => $participant->isMinor(),
                'school' => $participant->school?->name,
            ] : null,
            'team' => $this->team ? ['id' => $this->team->id, 'name' => $this->team->name] : null,
            'revision' => $this->current_revision,
            'captured_at' => $revision?->captured_at->toIso8601String(),
            'received_at' => $revision?->received_at->toIso8601String(),
            'average_score' => $this->scores_avg_total !== null ? round((float) $this->scores_avg_total, 2) : null,
            'scores_count' => (int) ($this->scores_count ?? 0),
            'photo_url' => $hasPhoto ? route('api.v1.contest.moderation.photo', ['submission' => $this->id]) : null,
            'thumbnail_url' => $hasPhoto && $revision->thumbnail_path !== null ? route('api.v1.contest.moderation.photo', ['submission' => $this->id, 'size' => 'thumb']) : null,
        ];
    }
}
