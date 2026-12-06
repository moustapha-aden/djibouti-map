<?php

namespace App\Modules\ContestJudging\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestJudging\Http\Requests\ScoreRequest;
use App\Modules\ContestJudging\Http\Resources\JuryPhotoResource;
use App\Modules\ContestJudging\Services\JudgingService;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Services\SubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** The juror's screens: photos (map and list), progress, scoring, photo files. */
class JudgingController extends Controller
{
    public function __construct(private readonly JudgingService $judging) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'filter' => ['nullable', 'in:all,to_score,scored'],
            'city_id' => ['nullable', 'integer'],
        ]);
        $juror = $this->user($request);

        return response()->json([
            'data' => JuryPhotoResource::collection($this->judging->photos($juror, $filters))->resolve($request),
            'meta' => $this->judging->progress($juror),
        ]);
    }

    public function show(Request $request, Submission $submission): JuryPhotoResource
    {
        return new JuryPhotoResource($this->judging->photo($submission, $this->user($request)));
    }

    public function score(ScoreRequest $request, Submission $submission): JuryPhotoResource
    {
        $juror = $this->user($request);
        /** @var array{photo_quality: int, heritage_interest: int, story_quality: int} $marks */
        $marks = $request->validated();
        $this->judging->score($submission, $juror, $marks);

        return new JuryPhotoResource($this->judging->photo($submission, $juror));
    }

    public function photo(Request $request, Submission $submission): StreamedResponse
    {
        if ($submission->status !== SubmissionStatus::Validated) {
            throw new HttpException(404, 'Photo introuvable.');
        }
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

    private function user(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }
}
