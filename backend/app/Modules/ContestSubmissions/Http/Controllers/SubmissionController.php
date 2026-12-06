<?php

namespace App\Modules\ContestSubmissions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestSubmissions\Http\Requests\SubmissionRequest;
use App\Modules\ContestSubmissions\Http\Resources\SubmissionResource;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Services\SubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * The participant's photos: sending (also from the offline queue), « Mes envois », correction,
 * and the files themselves (private disk, served only to their author for now).
 */
class SubmissionController extends Controller
{
    public function __construct(private readonly SubmissionService $submissions) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return SubmissionResource::collection($this->submissions->listFor($this->participant($request)));
    }

    /** 201 for a new photo, 200 when the same client_uuid was already received (retry). */
    public function store(SubmissionRequest $request): JsonResponse
    {
        $photo = $request->file('photo');
        ['submission' => $submission, 'created' => $created] = $this->submissions->submit(
            $this->participant($request),
            $request->safe()->except('photo'),
            $photo,
            $this->user($request),
        );

        return (new SubmissionResource($submission->load(['currentRevision', 'sector:id,code,name', 'latestDecision'])))->response()->setStatusCode($created ? 201 : 200);
    }

    public function correct(SubmissionRequest $request, Submission $submission): SubmissionResource
    {
        $corrected = $this->submissions->correct($submission, $this->participant($request), $request->safe()->except('photo'), $request->file('photo'), $this->user($request));

        return new SubmissionResource($corrected->load(['currentRevision', 'sector:id,code,name', 'latestDecision']));
    }

    /** Sector and excluded zones for the checks made on the phone, offline included. */
    public function territory(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->submissions->territory($this->participant($request))]);
    }

    public function photo(Request $request, Submission $submission): StreamedResponse
    {
        if ($submission->participant_id !== $this->participant($request)->id) {
            throw new HttpException(403, 'Cette photo n\'est pas la vôtre.');
        }
        $revision = $submission->currentRevision;
        $path = $request->query('size') === 'thumb' ? $revision?->thumbnail_path : $revision?->photo_path;
        if ($path === null || ! Storage::disk(SubmissionService::DISK)->exists($path)) {
            throw new HttpException(404, 'Photo introuvable.');
        }

        return Storage::disk(SubmissionService::DISK)->response($path, null, [
            'Content-Type' => 'image/jpeg',
            'Cache-Control' => 'private, max-age=86400',
        ]);
    }

    private function user(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function participant(Request $request): ContestParticipant
    {
        $participant = $this->user($request)->participant()->first();
        if ($participant === null) {
            throw new HttpException(409, 'Terminez d\'abord votre inscription au concours.');
        }

        return $participant;
    }
}
