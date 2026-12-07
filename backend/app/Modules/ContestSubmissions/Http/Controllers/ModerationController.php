<?php

namespace App\Modules\ContestSubmissions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestSubmissions\Enums\ModerationDecision;
use App\Modules\ContestSubmissions\Enums\ModerationReason;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Http\Requests\ModerationDecisionRequest;
use App\Modules\ContestSubmissions\Http\Resources\ModerationSubmissionResource;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Services\ModerationService;
use App\Modules\ContestSubmissions\Services\SubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Moderation queue of the contest: list, one photo with its checks, decision, photo files.
 */
class ModerationController extends Controller
{
    public function __construct(private readonly ModerationService $moderation) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(['', ...array_map(fn (SubmissionStatus $status): string => $status->value, array_filter(SubmissionStatus::cases(), fn (SubmissionStatus $status): bool => $status !== SubmissionStatus::Refused))])],
            'city_id' => ['nullable', 'integer'],
            'commune_id' => ['nullable', 'integer'],
        ]);
        $page = $this->moderation->queue($filters);

        return response()->json([
            'data' => collect($page->items())->map(fn (Submission $submission): array => (new ModerationSubmissionResource($submission))->resolve($request))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'counts' => $this->moderation->counts(),
            ],
        ]);
    }

    public function show(Submission $submission): ModerationSubmissionResource
    {
        $this->ensureModerated($submission);
        $submission->load(['currentRevision', 'commune.district:id,name', 'neighborhood:id,name', 'participant:id,pseudonym,guardian_consent_status', 'decisions']);

        return new ModerationSubmissionResource($submission, [
            'checks' => $this->moderation->checks($submission),
            'geometry' => $this->moderation->geometries($submission),
        ]);
    }

    public function decide(ModerationDecisionRequest $request, Submission $submission): ModerationSubmissionResource
    {
        $this->ensureModerated($submission);
        /** @var User $moderator */
        $moderator = $request->user();
        $decided = $this->moderation->decide(
            $submission,
            (int) $request->validated('revision'),
            ModerationDecision::from($request->validated('decision')),
            ModerationReason::tryFrom((string) $request->validated('reason_code')),
            $request->validated('message'),
            $moderator,
        );
        $decided->load(['currentRevision', 'commune.district:id,name', 'neighborhood:id,name', 'participant:id,pseudonym,guardian_consent_status', 'decisions']);

        return new ModerationSubmissionResource($decided);
    }

    /** Reasons offered for each decision. */
    public function reasons(): JsonResponse
    {
        $list = fn (ModerationDecision $decision): array => array_map(fn (ModerationReason $reason): array => [
            'code' => $reason->value,
            'label' => $reason->label(),
            'needs_new_photo' => $reason->needsNewPhoto(),
            'needs_message' => $reason->needsMessage(),
        ], ModerationReason::forDecision($decision));

        return response()->json(['data' => [
            'correction_requested' => $list(ModerationDecision::CorrectionRequested),
            'rejected' => $list(ModerationDecision::Rejected),
        ]]);
    }

    public function photo(Request $request, Submission $submission): StreamedResponse
    {
        $this->ensureModerated($submission);
        $revision = $submission->currentRevision;
        $path = $request->query('size') === 'thumb' ? $revision?->thumbnail_path : $revision?->photo_path;
        if ($path === null || ! Storage::disk(SubmissionService::DISK)->exists($path)) {
            throw new HttpException(404, 'Photo introuvable.');
        }

        return Storage::disk(SubmissionService::DISK)->response($path, null, [
            'Content-Type' => 'image/jpeg',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    /** Refused photos (automatic check) never reach moderation: their file is not even kept. */
    private function ensureModerated(Submission $submission): void
    {
        if ($submission->status === SubmissionStatus::Refused) {
            throw new HttpException(404, 'Photo introuvable.');
        }
    }
}
