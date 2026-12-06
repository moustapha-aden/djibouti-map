<?php

namespace App\Modules\ContestTerritory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestTerritory\Http\Requests\ExcludedZoneRequest;
use App\Modules\ContestTerritory\Http\Resources\ExcludedZoneResource;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\ContestTerritory\Services\ExcludedZoneService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

/**
 * Excluded zones: contest staff only (see routes), written by cartographers and administrators.
 */
class ExcludedZoneController extends Controller
{
    public function __construct(private readonly ExcludedZoneService $zones) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'integer']]);

        return ExcludedZoneResource::collection($this->zones->list(isset($filters['city_id']) ? (int) $filters['city_id'] : null));
    }

    public function geojson(Request $request): JsonResponse
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'integer']]);

        return response()->json(
            $this->zones->featureCollection(isset($filters['city_id']) ? (int) $filters['city_id'] : null),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }

    public function store(ExcludedZoneRequest $request): JsonResponse
    {
        return (new ExcludedZoneResource($this->zones->create($request->validated(), $this->actor($request))))
            ->response()
            ->setStatusCode(201);
    }

    public function update(ExcludedZoneRequest $request, ExcludedZone $zone): ExcludedZoneResource
    {
        return new ExcludedZoneResource($this->zones->update($zone, $request->validated(), $this->actor($request)));
    }

    public function destroy(ExcludedZone $zone): Response
    {
        $this->zones->delete($zone);

        return response()->noContent();
    }

    private function actor(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }
}
