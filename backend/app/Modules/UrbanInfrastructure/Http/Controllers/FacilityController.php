<?php

namespace App\Modules\UrbanInfrastructure\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Http\Requests\StoreFacilityRequest;
use App\Modules\UrbanInfrastructure\Http\Requests\UpdateFacilityRequest;
use App\Modules\UrbanInfrastructure\Http\Resources\FacilityResource;
use App\Modules\UrbanInfrastructure\Models\Facility;
use App\Modules\UrbanInfrastructure\Services\FacilityService;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class FacilityController extends Controller
{
    public function __construct(
        private readonly FacilityService $facilities,
        private readonly RecordJournal $journal,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category' => ['sometimes', 'array'],
            'category.*' => [Rule::enum(FacilityCategory::class)],
            'data_status' => ['sometimes', Rule::enum(DataStatus::class)],
            'region_id' => ['sometimes', 'integer'],
            'district_id' => ['sometimes', 'integer'],
            'neighborhood_id' => ['sometimes', 'integer'],
            'bbox' => ['sometimes', 'string', 'regex:/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/'],
            'per_page' => ['sometimes', 'integer', 'between:1,500'],
        ]);

        return FacilityResource::collection($this->facilities->paginate([
            'q' => $filters['q'] ?? null,
            'categories' => $filters['category'] ?? [],
            'data_status' => $filters['data_status'] ?? null,
            'area' => $this->areaFilter($filters),
            'bbox' => $this->bbox($filters['bbox'] ?? null),
        ], (int) ($filters['per_page'] ?? 100)));
    }

    /**
     * Fields recorded in the activity journal.
     *
     * @var list<string>
     */
    private const JOURNAL_FIELDS = ['name', 'category', 'subcategory', 'description', 'address', 'data_status', 'source', 'longitude', 'latitude'];

    public function store(StoreFacilityRequest $request): JsonResponse
    {
        $facility = DB::transaction(function () use ($request): Facility {
            $facility = $this->facilities->create($request->validated());
            $this->journal->created('facility', $facility, self::JOURNAL_FIELDS);

            return $facility;
        });

        return (new FacilityResource($facility))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $facility): FacilityResource
    {
        return new FacilityResource($this->facilities->find($facility));
    }

    public function update(UpdateFacilityRequest $request, Facility $facility): FacilityResource
    {
        // With coordinates (longitude / latitude columns) for a field-by-field comparison.
        $before = $this->facilities->find($facility->id)->getAttributes();
        $validated = $request->validated();

        $updated = DB::transaction(function () use ($facility, $before, $validated): Facility {
            $updated = $this->facilities->update($facility, $validated);
            $this->journal->updated('facility', $before, $updated, $validated, self::JOURNAL_FIELDS);

            return $updated;
        });

        return new FacilityResource($updated);
    }

    /**
     * @throws AuthorizationException when a manager targets an official record.
     */
    public function destroy(Request $request, Facility $facility): Response
    {
        if ($reason = DataAccess::denialReason($request->user(), $facility)) {
            throw new AuthorizationException($reason);
        }

        DB::transaction(function () use ($facility): void {
            $this->journal->deleted('facility', $this->facilities->find($facility->id), self::JOURNAL_FIELDS);
            $this->facilities->delete($facility);
        });

        return response()->noContent();
    }

    /** Facilities as GeoJSON points (WGS 84), optionally filtered by category. */
    public function geojson(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'category' => ['sometimes', 'array'],
            'category.*' => [Rule::enum(FacilityCategory::class)],
        ]);

        return response()->json(
            $this->facilities->featureCollection($filters['category'] ?? []),
            headers: ['Content-Type' => 'application/geo+json'],
        );
    }

    public function summary(): JsonResponse
    {
        return response()->json(['data' => $this->facilities->summary()]);
    }

    /**
     * Most specific administrative filter wins (neighborhood > district > region).
     *
     * @param  array<string, mixed>  $filters
     * @return array{level: GeoLevel, id: int}|null
     */
    private function areaFilter(array $filters): ?array
    {
        foreach ([GeoLevel::Neighborhood, GeoLevel::District, GeoLevel::Region] as $level) {
            if (isset($filters["{$level->value}_id"])) {
                return ['level' => $level, 'id' => (int) $filters["{$level->value}_id"]];
            }
        }

        return null;
    }

    /**
     * @return array{float, float, float, float}|null [west, south, east, north]
     *
     * @throws ValidationException
     */
    private function bbox(?string $bbox): ?array
    {
        if ($bbox === null) {
            return null;
        }

        [$west, $south, $east, $north] = array_map('floatval', explode(',', $bbox));
        if ($west >= $east || $south >= $north) {
            throw ValidationException::withMessages(['bbox' => 'Emprise invalide : ouest,sud,est,nord attendus.']);
        }

        return [$west, $south, $east, $north];
    }
}
