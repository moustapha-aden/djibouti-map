<?php

namespace App\Modules\Regions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonExporter;
use App\Modules\Regions\Http\Requests\StoreRegionRequest;
use App\Modules\Regions\Http\Requests\UpdateRegionRequest;
use App\Modules\Regions\Http\Resources\RegionResource;
use App\Modules\Regions\Models\Region;
use App\Modules\Regions\Services\RegionService;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class RegionController extends Controller
{
    public function __construct(
        private readonly RegionService $regions,
        private readonly RecordJournal $journal,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'data_status' => ['sometimes', Rule::enum(DataStatus::class)],
        ]);

        return RegionResource::collection($this->regions->list([
            'q' => $filters['q'] ?? null,
            'data_status' => $filters['data_status'] ?? null,
        ]));
    }

    public function store(StoreRegionRequest $request): JsonResponse
    {
        $region = DB::transaction(function () use ($request): Region {
            $region = $this->regions->create($request->validated());
            $this->journal->created('region', $region, self::journalFields(), (bool) $region->has_geometry);

            return $region;
        });

        return (new RegionResource($region))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $region): RegionResource
    {
        return new RegionResource($this->regions->find($region));
    }

    public function update(UpdateRegionRequest $request, Region $region): RegionResource
    {
        $before = $region->getAttributes();
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($region, $before, $validated): Region {
            $updated = $this->regions->update($region, $validated);
            $this->journal->updated('region', $before, $updated, $validated, self::journalFields(), RecordJournal::geometryChange($before, $validated));

            return $updated;
        });

        return new RegionResource($updated);
    }

    /**
     * @throws AuthorizationException when a manager targets an official record.
     */
    public function destroy(Request $request, Region $region): Response
    {
        if ($reason = DataAccess::denialReason($request->user(), $region)) {
            throw new AuthorizationException($reason);
        }

        DB::transaction(function () use ($region): void {
            $this->journal->deleted('region', $region, self::journalFields());
            $this->regions->delete($region);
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
        return array_values(array_filter(['name', 'code', 'description', 'data_status', 'source', GeoLevel::Region->parentKey()]));
    }

    /** Areas with a geometry, as a GeoJSON FeatureCollection (WGS 84). */
    public function geojson(GeoJsonExporter $exporter): JsonResponse
    {
        return response()->json(
            $exporter->featureCollection(GeoLevel::Region),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }
}
