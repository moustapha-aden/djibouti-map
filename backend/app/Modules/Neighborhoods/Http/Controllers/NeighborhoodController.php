<?php

namespace App\Modules\Neighborhoods\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Services\GeoJsonExporter;
use App\Modules\Neighborhoods\Http\Requests\StoreNeighborhoodRequest;
use App\Modules\Neighborhoods\Http\Requests\UpdateNeighborhoodRequest;
use App\Modules\Neighborhoods\Http\Resources\NeighborhoodResource;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Neighborhoods\Services\NeighborhoodService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class NeighborhoodController extends Controller
{
    public function __construct(private readonly NeighborhoodService $neighborhoods) {}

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
        return (new NeighborhoodResource($this->neighborhoods->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $neighborhood): NeighborhoodResource
    {
        return new NeighborhoodResource($this->neighborhoods->find($neighborhood));
    }

    public function update(UpdateNeighborhoodRequest $request, Neighborhood $neighborhood): NeighborhoodResource
    {
        return new NeighborhoodResource($this->neighborhoods->update($neighborhood, $request->validated()));
    }

    public function destroy(Neighborhood $neighborhood): Response
    {
        $this->neighborhoods->delete($neighborhood);

        return response()->noContent();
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
