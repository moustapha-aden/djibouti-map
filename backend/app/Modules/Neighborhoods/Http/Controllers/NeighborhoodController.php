<?php

namespace App\Modules\Neighborhoods\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonExporter;
use App\Modules\Neighborhoods\Http\Requests\StoreNeighborhoodRequest;
use App\Modules\Neighborhoods\Http\Requests\UpdateNeighborhoodRequest;
use App\Modules\Neighborhoods\Http\Resources\NeighborhoodResource;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Neighborhoods\Services\NeighborhoodService;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class NeighborhoodController extends Controller
{
    public function __construct(
        private readonly NeighborhoodService $neighborhoods,
        private readonly RecordJournal $journal,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'data_status' => ['sometimes', Rule::enum(DataStatus::class)],
            'district_id' => ['sometimes', 'integer'],
        ]);

        return NeighborhoodResource::collection($this->neighborhoods->list([
            'q' => $filters['q'] ?? null,
            'data_status' => $filters['data_status'] ?? null,
            'parent_id' => $filters['district_id'] ?? null,
        ]));
    }

    public function store(StoreNeighborhoodRequest $request): JsonResponse
    {
        $neighborhood = DB::transaction(function () use ($request): Neighborhood {
            $neighborhood = $this->neighborhoods->create($request->validated());
            $this->journal->created('neighborhood', $neighborhood, self::journalFields(), (bool) $neighborhood->has_geometry);

            return $neighborhood;
        });

        return (new NeighborhoodResource($neighborhood))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $neighborhood): NeighborhoodResource
    {
        return new NeighborhoodResource($this->neighborhoods->find($neighborhood));
    }

    public function update(UpdateNeighborhoodRequest $request, Neighborhood $neighborhood): NeighborhoodResource
    {
        $before = $neighborhood->getAttributes();
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($neighborhood, $before, $validated): Neighborhood {
            $updated = $this->neighborhoods->update($neighborhood, $validated);
            $this->journal->updated('neighborhood', $before, $updated, $validated, self::journalFields(), RecordJournal::geometryChange($before, $validated));

            return $updated;
        });

        return new NeighborhoodResource($updated);
    }

    /**
     * @throws AuthorizationException when a manager targets an official record.
     */
    public function destroy(Request $request, Neighborhood $neighborhood): Response
    {
        if ($reason = DataAccess::denialReason($request->user(), $neighborhood)) {
            throw new AuthorizationException($reason);
        }

        DB::transaction(function () use ($neighborhood): void {
            $this->journal->deleted('neighborhood', $neighborhood, self::journalFields());
            $this->neighborhoods->delete($neighborhood);
        });

        return response()->noContent();
    }

    /**
     * Fields recorded in the activity journal (the geometry is only flagged as changed).
     *
     * @return list<string>
     */
    private static function journalFields(): array
    {
        return array_values(array_filter(['name', 'code', 'description', 'data_status', 'source', GeoLevel::Neighborhood->parentKey()]));
    }

    /** Areas with a geometry, as a GeoJSON FeatureCollection (WGS 84). */
    public function geojson(GeoJsonExporter $exporter): JsonResponse
    {
        return response()->json(
            $exporter->featureCollection(GeoLevel::Neighborhood),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }
}
