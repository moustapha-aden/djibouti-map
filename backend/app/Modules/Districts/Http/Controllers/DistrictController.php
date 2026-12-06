<?php

namespace App\Modules\Districts\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Districts\Http\Requests\StoreDistrictRequest;
use App\Modules\Districts\Http\Requests\UpdateDistrictRequest;
use App\Modules\Districts\Http\Resources\DistrictResource;
use App\Modules\Districts\Models\District;
use App\Modules\Districts\Services\DistrictService;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonExporter;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class DistrictController extends Controller
{
    public function __construct(
        private readonly DistrictService $districts,
        private readonly RecordJournal $journal,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'data_status' => ['sometimes', Rule::enum(DataStatus::class)],
            'region_id' => ['sometimes', 'integer'],
        ]);

        return DistrictResource::collection($this->districts->list([
            'q' => $filters['q'] ?? null,
            'data_status' => $filters['data_status'] ?? null,
            'parent_id' => $filters['region_id'] ?? null,
        ]));
    }

    public function store(StoreDistrictRequest $request): JsonResponse
    {
        $district = DB::transaction(function () use ($request): District {
            $district = $this->districts->create($request->validated());
            $this->journal->created('district', $district, self::journalFields(), (bool) $district->has_geometry);

            return $district;
        });

        return (new DistrictResource($district))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $district): DistrictResource
    {
        return new DistrictResource($this->districts->find($district));
    }

    public function update(UpdateDistrictRequest $request, District $district): DistrictResource
    {
        $before = $district->getAttributes();
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($district, $before, $validated): District {
            $updated = $this->districts->update($district, $validated);
            $this->journal->updated('district', $before, $updated, $validated, self::journalFields(), RecordJournal::geometryChange($before, $validated));

            return $updated;
        });

        return new DistrictResource($updated);
    }

    /**
     * @throws AuthorizationException when a manager targets an official record.
     */
    public function destroy(Request $request, District $district): Response
    {
        if ($reason = DataAccess::denialReason($request->user(), $district)) {
            throw new AuthorizationException($reason);
        }

        DB::transaction(function () use ($district): void {
            $this->journal->deleted('district', $district, self::journalFields());
            $this->districts->delete($district);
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
        return array_values(array_filter(['name', 'code', 'description', 'data_status', 'source', GeoLevel::District->parentKey()]));
    }

    /** Areas with a geometry, as a GeoJSON FeatureCollection (WGS 84). */
    public function geojson(GeoJsonExporter $exporter): JsonResponse
    {
        return response()->json(
            $exporter->featureCollection(GeoLevel::District),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }
}
