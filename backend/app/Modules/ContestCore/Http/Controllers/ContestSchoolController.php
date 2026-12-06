<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestCore\Http\Requests\ContestSchoolRequest;
use App\Modules\ContestCore\Http\Requests\ImportSchoolsRequest;
use App\Modules\ContestCore\Http\Resources\ContestSchoolResource;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\ContestCore\Services\ContestSchoolService;
use App\Modules\ContestCore\Services\SchoolCsvParser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use InvalidArgumentException;

/**
 * Schools of the contest: public list (registration form), managed by administrators.
 */
class ContestSchoolController extends Controller
{
    public function __construct(private readonly ContestSchoolService $schools) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'city_id' => ['sometimes', 'integer'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        return ContestSchoolResource::collection($this->schools->list([
            'city_id' => isset($filters['city_id']) ? (int) $filters['city_id'] : null,
            'q' => $filters['q'] ?? null,
        ]));
    }

    public function store(ContestSchoolRequest $request): JsonResponse
    {
        return (new ContestSchoolResource($this->schools->create($request->validated())))->response()->setStatusCode(201);
    }

    public function update(ContestSchoolRequest $request, ContestSchool $school): ContestSchoolResource
    {
        return new ContestSchoolResource($this->schools->update($school, $request->validated()));
    }

    public function destroy(ContestSchool $school): Response
    {
        $this->schools->delete($school);

        return response()->noContent();
    }

    /** All or nothing: on any invalid line, nothing is written and every error is listed (422). */
    public function import(ImportSchoolsRequest $request, SchoolCsvParser $parser): JsonResponse
    {
        try {
            $rows = $parser->parse((string) $request->file('file')?->get());
        } catch (InvalidArgumentException $exception) {
            return response()->json(['message' => $exception->getMessage(), 'errors' => ['file' => [$exception->getMessage()]]], 422);
        }
        if ($rows === []) {
            return response()->json(['message' => 'Le fichier ne contient aucun établissement.', 'errors' => ['file' => ['Le fichier ne contient aucun établissement.']]], 422);
        }

        /** @var User $user */
        $user = $request->user();
        $result = $this->schools->import($rows, (string) $request->validated('source'), $user);

        if ($result['errors'] !== []) {
            return response()->json([
                'message' => 'Import refusé : '.count($result['errors']).' ligne(s) invalide(s). Aucun établissement n\'a été enregistré.',
                'lines' => $result['errors'],
                // Same messages in the usual Laravel shape, read by the frontend HTTP client.
                'errors' => ['file' => array_map(fn (array $error): string => "Ligne {$error['line']} : {$error['message']}", $result['errors'])],
            ], 422);
        }

        return response()->json(['data' => $result]);
    }

    /** OpenStreetMap education facilities of the city that could be added as schools. */
    public function osmCandidates(ContestCity $city): JsonResponse
    {
        return response()->json(['data' => $this->schools->osmCandidates($city)]);
    }
}
