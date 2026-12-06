<?php

namespace App\Modules\Addressing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Addressing\Enums\StreetStatus;
use App\Modules\Addressing\Http\Requests\StreetRequest;
use App\Modules\Addressing\Http\Resources\StreetResource;
use App\Modules\Addressing\Models\Street;
use App\Modules\Addressing\Services\StreetService;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Administration\Services\RecordJournal;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Streets: public reading; writes for managers (commune validation: administrators).
 */
class StreetController extends Controller
{
    /** @var list<string> */
    private const JOURNAL_FIELDS = ['name', 'code', 'description', 'status', 'source'];

    public function __construct(
        private readonly StreetService $streets,
        private readonly RecordJournal $journal,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => ['sometimes', Rule::enum(StreetStatus::class)],
        ]);

        return StreetResource::collection($this->streets->list($filters));
    }

    public function show(int $street): StreetResource
    {
        return new StreetResource($this->streets->find($street));
    }

    public function store(StreetRequest $request): JsonResponse
    {
        $street = DB::transaction(function () use ($request): Street {
            $street = $this->streets->create($request->validated(), $request->user()?->id);
            $this->journal->created('street', $street, self::JOURNAL_FIELDS, (bool) $street->has_geometry);

            return $street;
        });

        return (new StreetResource($street))->response()->setStatusCode(201);
    }

    public function update(StreetRequest $request, Street $street): StreetResource
    {
        $before = $street->getAttributes();
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($street, $before, $validated): Street {
            $updated = $this->streets->update($street, $validated);
            $this->journal->updated('street', $before, $updated, $validated, self::JOURNAL_FIELDS, RecordJournal::geometryChange($before, $validated));

            return $updated;
        });

        return new StreetResource($updated);
    }

    public function destroy(Request $request, Street $street): Response
    {
        if ($reason = AddressingAccess::streetDenial($request->user(), $street)) {
            throw new AuthorizationException($reason);
        }

        DB::transaction(function () use ($street): void {
            $this->journal->deleted('street', $street, self::JOURNAL_FIELDS);
            $this->streets->delete($street);
        });

        return response()->noContent();
    }

    public function geojson(): JsonResponse
    {
        return response()->json($this->streets->featureCollection(), headers: ['Content-Type' => 'application/geo+json']);
    }
}
