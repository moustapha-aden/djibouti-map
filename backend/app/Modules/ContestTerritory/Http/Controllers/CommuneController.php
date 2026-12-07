<?php

namespace App\Modules\ContestTerritory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestTerritory\Http\Requests\CommuneRequest;
use App\Modules\ContestTerritory\Services\CommuneService;
use App\Modules\ContestTerritory\Support\TerritoryAccess;
use App\Modules\Districts\Models\District;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Communes of the contest. Reading: open communes for everybody, every commune of the contest
 * cities for the contest staff. Writing (places, opening): cartographers and administrators.
 */
class CommuneController extends Controller
{
    public function __construct(private readonly CommuneService $communes) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'integer']]);

        return response()->json(['data' => $this->communes->list(
            isset($filters['city_id']) ? (int) $filters['city_id'] : null,
            TerritoryAccess::canSeeAll($request->user('sanctum')),
        )]);
    }

    public function geojson(Request $request): JsonResponse
    {
        $filters = $request->validate(['city_id' => ['sometimes', 'integer']]);

        return response()->json(
            $this->communes->featureCollection(isset($filters['city_id']) ? (int) $filters['city_id'] : null, TerritoryAccess::canSeeAll($request->user('sanctum'))),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }

    /** The commune is addressed by its district: its contest row is created on the first change. */
    public function update(CommuneRequest $request, District $district): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $commune = $this->communes->update($district, $request->validated(), $actor);
        $row = collect($this->communes->list($commune->city_id, true))->firstWhere('district_id', $district->id);

        return response()->json(['data' => $row]);
    }
}
