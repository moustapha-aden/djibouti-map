<?php

namespace App\Modules\ContestTerritory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestTerritory\Enums\SectorStatus;
use App\Modules\ContestTerritory\Http\Requests\ChangeSectorStatusRequest;
use App\Modules\ContestTerritory\Http\Requests\SectorRequest;
use App\Modules\ContestTerritory\Http\Resources\SectorResource;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\ContestTerritory\Services\OverlapDetector;
use App\Modules\ContestTerritory\Services\SectorService;
use App\Modules\ContestTerritory\Support\GeometrySql;
use App\Modules\ContestTerritory\Support\TerritoryAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * Contest sectors. Reading: published sectors for everybody, every sector for the contest
 * staff (TerritoryAccess). Writing: cartographers and administrators (contest-map).
 */
class SectorController extends Controller
{
    public function __construct(private readonly SectorService $sectors) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'city_id' => ['sometimes', 'integer'],
            'status' => ['sometimes', Rule::enum(SectorStatus::class)],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        return SectorResource::collection($this->sectors->list([
            'city_id' => isset($filters['city_id']) ? (int) $filters['city_id'] : null,
            'status' => $filters['status'] ?? null,
            'q' => $filters['q'] ?? null,
        ], TerritoryAccess::canSeeAll($request->user('sanctum'))));
    }

    public function geojson(Request $request): JsonResponse
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'integer']]);

        return response()->json(
            $this->sectors->featureCollection(isset($filters['city_id']) ? (int) $filters['city_id'] : null, TerritoryAccess::canSeeAll($request->user('sanctum'))),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }

    public function show(Request $request, int $sector): SectorResource
    {
        return new SectorResource($this->sectors->find($sector, TerritoryAccess::canSeeAll($request->user('sanctum'))));
    }

    public function store(SectorRequest $request): JsonResponse
    {
        return (new SectorResource($this->sectors->create($request->validated(), $this->actor($request))))
            ->response()
            ->setStatusCode(201);
    }

    public function update(SectorRequest $request, Sector $sector): SectorResource
    {
        return new SectorResource($this->sectors->update($sector, $request->validated(), $this->actor($request)));
    }

    public function status(ChangeSectorStatusRequest $request, Sector $sector): SectorResource
    {
        return new SectorResource($this->sectors->changeStatus($sector, $request->nextStatus(), $this->actor($request)));
    }

    public function destroy(Sector $sector): Response
    {
        $this->sectors->delete($sector);

        return response()->noContent();
    }

    /** History of the outlines, newest first. */
    public function versions(Sector $sector): JsonResponse
    {
        return response()->json(['data' => $this->sectors->versions($sector)->map(fn ($version): array => [
            'version' => $version->version,
            'area_m2' => (int) round((float) $version->getAttribute('area_m2')),
            'author' => $version->author?->name,
            'created_at' => $version->created_at->toIso8601String(),
            'geometry' => GeometrySql::decode($version->getAttribute('geometry_geojson')),
        ])->all()]);
    }

    /** Sectors overlapping another sector or an excluded zone. */
    public function overlaps(Request $request, OverlapDetector $detector): JsonResponse
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'integer']]);

        return response()->json(['data' => $detector->overlaps(isset($filters['city_id']) ? (int) $filters['city_id'] : null)]);
    }

    private function actor(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }
}
