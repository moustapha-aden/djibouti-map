<?php

namespace App\Modules\ContestSubmissions\Http\Resources;

use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Models\SubmissionDecision;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A photo as moderators see it. Anonymity (plan, section 4.5): only the pseudonym and the
 * « mineur » flag of the author, never the name, phone, birth date, school or team.
 *
 * @mixin Submission
 */
class ModerationSubmissionResource extends JsonResource
{
    /**
     * @param  array<string, mixed>|null  $details  checks and geometries, for the detail view only
     */
    public function __construct(Submission $resource, private readonly ?array $details = null)
    {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $revision = $this->currentRevision;
        $hasPhoto = $revision?->photo_path !== null;

        return [
            'id' => $this->id,
            'author' => [
                'pseudonym' => $this->participant?->pseudonym,
                'minor' => (bool) $this->participant?->isMinor(),
            ],
            'category' => $this->category->value,
            'category_label' => $this->category->label(),
            'title' => $this->title,
            'local_name' => $this->local_name,
            'local_language' => $this->local_language?->value,
            'local_language_label' => $this->local_language?->label(),
            'story' => $this->story,
            'people_declaration' => $this->people_declaration->value,
            'people_declaration_label' => $this->people_declaration->label(),
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'revision' => $this->current_revision,
            'commune' => $this->commune ? ['id' => $this->commune->id, 'name' => $this->commune->journalLabel()] : null,
            'neighborhood' => $this->neighborhood ? ['id' => $this->neighborhood->id, 'name' => $this->neighborhood->name] : null,
            'captured_at' => $revision?->captured_at->toIso8601String(),
            'received_at' => $revision?->received_at->toIso8601String(),
            'photo_url' => $hasPhoto ? route('api.v1.contest.moderation.photo', ['submission' => $this->id]) : null,
            'thumbnail_url' => $hasPhoto && $revision->thumbnail_path !== null ? route('api.v1.contest.moderation.photo', ['submission' => $this->id, 'size' => 'thumb']) : null,
            'checks' => $this->when($this->details !== null, fn () => $this->details['checks'] ?? null),
            'geometry' => $this->when($this->details !== null, fn () => $this->details['geometry'] ?? null),
            'history' => $this->when($this->relationLoaded('decisions'), fn () => $this->decisions->map(fn (SubmissionDecision $decision): array => [
                'revision' => $decision->revision,
                'decision' => $decision->decision->value,
                'decision_label' => $decision->decision->label(),
                'reason' => $decision->reason_code?->label(),
                'message' => $decision->message,
                'created_at' => $decision->created_at->toIso8601String(),
            ])->values()->all()),
        ];
    }
}
