<?php

namespace App\Modules\Districts\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Districts\Http\Requests\StoreDistrictRequest;
use App\Modules\Districts\Http\Requests\UpdateDistrictRequest;
use App\Modules\Districts\Http\Resources\DistrictResource;
use App\Modules\Districts\Models\District;
use App\Modules\Districts\Services\DistrictService;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonExporter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class DistrictController extends Controller
{
    public function __construct(private readonly DistrictService $districts) {}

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
        return (new DistrictResource($this->districts->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $district): DistrictResource
    {
        return new DistrictResource($this->districts->find($district));
    }

    public function update(UpdateDistrictRequest $request, District $district): DistrictResource
    {
        return new DistrictResource($this->districts->update($district, $request->validated()));
    }

    public function destroy(District $district): Response
    {
        $this->districts->delete($district);

        return response()->noContent();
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
