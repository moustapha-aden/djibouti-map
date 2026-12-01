<?php

namespace App\Modules\Regions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonExporter;
use App\Modules\Regions\Http\Requests\StoreRegionRequest;
use App\Modules\Regions\Http\Requests\UpdateRegionRequest;
use App\Modules\Regions\Http\Resources\RegionResource;
use App\Modules\Regions\Models\Region;
use App\Modules\Regions\Services\RegionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class RegionController extends Controller
{
    public function __construct(private readonly RegionService $regions) {}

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
        return (new RegionResource($this->regions->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $region): RegionResource
    {
        return new RegionResource($this->regions->find($region));
    }

    public function update(UpdateRegionRequest $request, Region $region): RegionResource
    {
        return new RegionResource($this->regions->update($region, $request->validated()));
    }

    public function destroy(Region $region): Response
    {
        $this->regions->delete($region);

        return response()->noContent();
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
