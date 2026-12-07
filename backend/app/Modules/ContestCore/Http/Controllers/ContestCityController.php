<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Http\Requests\UpdateContestCityRequest;
use App\Modules\ContestCore\Http\Resources\ContestCityResource;
use App\Modules\ContestCore\Models\ContestCity;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

/**
 * Cities of the contest (= regions of the map) and their communes (= districts).
 */
class ContestCityController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        $counts = [
            'communes',
            'schools',
            'contestCommunes as open_communes_count' => fn (Builder $query) => $query->where('is_open', true),
        ];

        return ContestCityResource::collection(
            ContestCity::query()->with('region:id,name')->withCount($counts)->orderBy('display_name')->get(),
        );
    }

    /** Registrations opened or closed, display name; journaled. */
    public function update(UpdateContestCityRequest $request, ContestCity $city, AuditLogger $audit): ContestCityResource
    {
        DB::transaction(function () use ($request, $city, $audit): void {
            $before = $city->only(['display_name', 'registration_open']);
            $city->fill($request->validated());
            $changes = AuditLogger::diff($before, $city->only(['display_name', 'registration_open']), array_keys($request->validated()));
            if ($changes === []) {
                return;
            }
            $city->save();
            $audit->record('updated', 'contest_city', $city->id, $city->journalLabel(), $changes);
        });

        return new ContestCityResource($city->load('region:id,name'));
    }

    /** Communes of the city: the districts of its region. */
    public function communes(ContestCity $city): JsonResponse
    {
        return response()->json(['data' => $city->communes()->orderBy('name')->get(['id', 'name', 'code'])]);
    }
}
