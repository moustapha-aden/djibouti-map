<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\ContestTerritory\Exceptions\TerritoryInUseException;
use App\Modules\Geography\Support\LikePattern;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Schools of the contest: manual entry, import of the MENFOP list (CSV, all or nothing) and
 * suggestions from the OpenStreetMap education facilities already on the map.
 */
class ContestSchoolService
{
    /** @var list<string> */
    public const JOURNAL_FIELDS = ['name', 'city_id', 'district_id', 'facility_id', 'source'];

    public function __construct(
        private readonly RecordJournal $journal,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array{city_id?: int|null, q?: string|null}  $filters
     * @return Collection<int, ContestSchool>
     */
    public function list(array $filters): Collection
    {
        return $this->query()
            ->when($filters['city_id'] ?? null, fn (Builder $query, int $cityId) => $query->where('city_id', $cityId))
            ->when($filters['q'] ?? null, fn (Builder $query, string $search) => $query->whereLike('name', LikePattern::contains($search)))
            ->orderBy('name')
            ->get();
    }

    public function find(int $id): ContestSchool
    {
        return $this->query()->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $data  Validated input; with facility_id, the position (and by
     *                                      default the name) come from the OSM facility.
     */
    public function create(array $data): ContestSchool
    {
        return DB::transaction(function () use ($data): ContestSchool {
            $school = new ContestSchool($data);
            if (! empty($data['facility_id']) && empty($data['name'])) {
                $school->name = (string) DB::table('facilities')->where('id', $data['facility_id'])->value('name');
            }
            if (! empty($data['facility_id']) && empty($data['source'])) {
                $school->source = 'OpenStreetMap (équipement de la carte)';
            }
            $school->save();
            $this->copyFacilityLocation($school);
            $this->journal->created('contest_school', $school, self::JOURNAL_FIELDS);

            return $this->find($school->id);
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(ContestSchool $school, array $data): ContestSchool
    {
        return DB::transaction(function () use ($school, $data): ContestSchool {
            $before = $school->getAttributes();
            $school->fill($data)->save();
            if (array_key_exists('facility_id', $data)) {
                $this->copyFacilityLocation($school);
            }
            $this->journal->updated('contest_school', $before, $school, $data, self::JOURNAL_FIELDS);

            return $this->find($school->id);
        });
    }

    /**
     * @throws TerritoryInUseException when participants or referents belong to the school.
     */
    public function delete(ContestSchool $school): void
    {
        try {
            DB::transaction(function () use ($school): void {
                $this->journal->deleted('contest_school', $school, self::JOURNAL_FIELDS);
                $school->delete();
            });
        } catch (QueryException $exception) {
            if ($exception->getCode() === '23503') {
                throw new TerritoryInUseException("Impossible de supprimer « {$school->name} » : des participants ou un référent y sont rattachés.");
            }
            throw $exception;
        }
    }

    /**
     * Imports parsed CSV rows, all or nothing. Schools already present in their city (same name)
     * are skipped, so the same list can be imported again.
     *
     * @param  array<int, array{name: string, city: string, commune: string}>  $rows  Line number => row.
     * @return array{created: int, skipped: int, errors: list<array{line: int, message: string}>}
     */
    public function import(array $rows, string $source, User $actor): array
    {
        $cities = ContestCity::query()->with('region:id,name')->get();
        $cityIndex = [];
        foreach ($cities as $city) {
            $cityIndex[self::normalize($city->display_name)] = $city;
            if ($city->region) {
                $cityIndex[self::normalize($city->region->name)] ??= $city;
            }
        }
        $communes = DB::table('districts')->get(['id', 'name', 'region_id'])
            ->mapToGroups(fn (object $district): array => [$district->region_id => $district]);
        $existing = DB::table('contest_schools')->get(['city_id', 'name'])
            ->map(fn (object $school): string => $school->city_id.'|'.self::normalize($school->name))
            ->flip();

        $errors = [];
        $toCreate = [];
        $seen = [];
        $skipped = 0;
        foreach ($rows as $line => $row) {
            if ($row['name'] === '') {
                $errors[] = ['line' => $line, 'message' => 'Nom de l\'établissement manquant.'];

                continue;
            }
            $city = $cityIndex[self::normalize($row['city'])] ?? null;
            if ($city === null) {
                $errors[] = ['line' => $line, 'message' => "Ville inconnue : « {$row['city']} »."];

                continue;
            }
            $districtId = null;
            if ($row['commune'] !== '') {
                $district = ($communes[$city->region_id] ?? collect())->first(fn (object $district): bool => self::normalize($district->name) === self::normalize($row['commune']));
                if ($district === null) {
                    $errors[] = ['line' => $line, 'message' => "Commune « {$row['commune']} » inconnue à {$city->display_name}."];

                    continue;
                }
                $districtId = $district->id;
            }
            $key = $city->id.'|'.self::normalize($row['name']);
            if (isset($seen[$key])) {
                $errors[] = ['line' => $line, 'message' => "« {$row['name']} » apparaît deux fois pour {$city->display_name} (ligne {$seen[$key]})."];

                continue;
            }
            $seen[$key] = $line;
            if (isset($existing[$key])) {
                $skipped++;

                continue;
            }
            $toCreate[] = ['name' => $row['name'], 'city_id' => $city->id, 'district_id' => $districtId, 'source' => $source];
        }

        if ($errors !== []) {
            return ['created' => 0, 'skipped' => 0, 'errors' => $errors];
        }

        DB::transaction(function () use ($toCreate, $skipped, $source, $actor): void {
            $now = now();
            foreach (array_chunk($toCreate, 500) as $chunk) {
                DB::table('contest_schools')->insert(array_map(fn (array $row): array => [...$row, 'created_at' => $now, 'updated_at' => $now], $chunk));
            }
            $this->audit->record('imported', 'contest_school', null, 'Établissements scolaires (CSV)', [
                'source' => $source,
                'created' => count($toCreate),
                'skipped' => $skipped,
            ], $actor);
        });

        return ['created' => count($toCreate), 'skipped' => $skipped, 'errors' => []];
    }

    /**
     * Named OpenStreetMap education facilities located in the city's region and not yet linked
     * to a school (suggestions; nothing is created automatically).
     *
     * @return list<array{facility_id: int, name: string, subcategory: string|null, longitude: float, latitude: float}>
     */
    public function osmCandidates(ContestCity $city): array
    {
        $rows = DB::select(
            'SELECT f.id, f.name, f.subcategory, ST_X(f.location) AS longitude, ST_Y(f.location) AS latitude
             FROM facilities f
             JOIN regions r ON r.id = ? AND r.geometry IS NOT NULL AND ST_Covers(r.geometry, f.location)
             WHERE f.category = ? AND f.name IS NOT NULL AND f.name <> \'\'
               AND NOT EXISTS (SELECT 1 FROM contest_schools s WHERE s.facility_id = f.id)
               AND NOT EXISTS (SELECT 1 FROM contest_schools s WHERE s.city_id = ? AND lower(s.name) = lower(f.name))
             ORDER BY f.name
             LIMIT 500',
            [$city->region_id, FacilityCategory::Education->value, $city->id],
        );

        return array_map(fn (object $row): array => [
            'facility_id' => (int) $row->id,
            'name' => $row->name,
            'subcategory' => $row->subcategory,
            'longitude' => (float) $row->longitude,
            'latitude' => (float) $row->latitude,
        ], $rows);
    }

    /** Lower case, without accents, spaces / hyphens / apostrophes collapsed. */
    public static function normalize(string $value): string
    {
        return trim((string) preg_replace('/[\s\-\'’]+/u', ' ', Str::lower(Str::ascii($value))));
    }

    /**
     * @return Builder<ContestSchool>
     */
    private function query(): Builder
    {
        return ContestSchool::query()
            ->select('contest_schools.*')
            ->selectRaw('ST_X(location) AS longitude, ST_Y(location) AS latitude')
            ->with('district:id,name');
    }

    private function copyFacilityLocation(ContestSchool $school): void
    {
        DB::update(
            'UPDATE contest_schools SET location = (SELECT location FROM facilities WHERE id = contest_schools.facility_id) WHERE id = ?',
            [$school->id],
        );
    }
}
