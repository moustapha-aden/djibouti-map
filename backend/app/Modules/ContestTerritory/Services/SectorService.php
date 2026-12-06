<?php

namespace App\Modules\ContestTerritory\Services;

use App\Models\User;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\ContestTerritory\Enums\SectorStatus;
use App\Modules\ContestTerritory\Exceptions\TerritoryInUseException;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\ContestTerritory\Models\SectorVersion;
use App\Modules\ContestTerritory\Support\GeometrySql;
use App\Modules\Geography\Support\LikePattern;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Sectors of the contest: drawing, versions, lifecycle. Every write is journaled in the same
 * transaction. Every saved outline that differs from the current one creates a new version.
 */
class SectorService
{
    /** @var list<string> */
    public const JOURNAL_FIELDS = ['code', 'name', 'city_id', 'district_id', 'capacity', 'status'];

    public function __construct(private readonly RecordJournal $journal) {}

    /**
     * @param  array{city_id?: int|null, status?: string|null, q?: string|null}  $filters
     * @return Collection<int, Sector>
     */
    public function list(array $filters, bool $includeUnpublished): Collection
    {
        return $this->query($includeUnpublished)
            ->when($filters['city_id'] ?? null, fn (Builder $query, int $cityId) => $query->where('city_id', $cityId))
            ->when($filters['status'] ?? null, fn (Builder $query, string $status) => $query->where('status', $status))
            ->when($filters['q'] ?? null, fn (Builder $query, string $search) => $query->where(
                fn (Builder $query) => $query->whereLike('name', LikePattern::contains($search))->orWhereLike('code', LikePattern::contains($search)),
            ))
            ->orderBy('code')
            ->get();
    }

    public function find(int $id, bool $includeUnpublished, bool $withGeometry = true): Sector
    {
        $query = $this->query($includeUnpublished);
        if ($withGeometry) {
            $query->selectRaw('ST_AsGeoJSON(contest_sectors.geometry, ?) AS geometry_geojson', [GeometrySql::PRECISION]);
        }

        return $query->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $data  Validated input (geometry required).
     */
    public function create(array $data, User $actor): Sector
    {
        return DB::transaction(function () use ($data, $actor): Sector {
            $sector = new Sector(collect($data)->except('geometry')->all());
            $sector->setAttribute('geometry', GeometrySql::fromGeoJson($data['geometry']));
            $sector->status = SectorStatus::Draft;
            $sector->version = 1;
            $sector->created_by = $actor->id;
            $sector->updated_by = $actor->id;
            $sector->save();

            $this->snapshotVersion($sector->id, $actor);
            $this->journal->created('contest_sector', $this->find($sector->id, true, false), self::JOURNAL_FIELDS, true);

            return $this->find($sector->id, true);
        });
    }

    /**
     * @param  array<string, mixed>  $data  Validated input; `geometry` absent = outline unchanged.
     */
    public function update(Sector $sector, array $data, User $actor): Sector
    {
        return DB::transaction(function () use ($sector, $data, $actor): Sector {
            $before = $sector->getAttributes();
            $sector->fill(collect($data)->except('geometry')->all());
            $sector->updated_by = $actor->id;

            $geometryChange = null;
            if (isset($data['geometry']) && ! $this->sameOutline($sector->id, $data['geometry'])) {
                $sector->setAttribute('geometry', GeometrySql::fromGeoJson($data['geometry']));
                $sector->version = $sector->version + 1;
                $geometryChange = "modifiée (version {$sector->version})";
            }
            $sector->save();

            if ($geometryChange !== null) {
                $this->snapshotVersion($sector->id, $actor);
            }
            $this->journal->updated('contest_sector', $before, $this->find($sector->id, true, false), $data, self::JOURNAL_FIELDS, $geometryChange);

            return $this->find($sector->id, true);
        });
    }

    public function changeStatus(Sector $sector, SectorStatus $next, User $actor): Sector
    {
        return DB::transaction(function () use ($sector, $next, $actor): Sector {
            $before = $sector->getAttributes();
            $sector->status = $next;
            $sector->updated_by = $actor->id;
            $sector->save();
            $this->journal->updated('contest_sector', $before, $this->find($sector->id, true, false), ['status' => $next->value], self::JOURNAL_FIELDS);

            return $this->find($sector->id, true);
        });
    }

    /**
     * @throws TerritoryInUseException when reservations or photos reference the sector.
     */
    public function delete(Sector $sector): void
    {
        try {
            DB::transaction(function () use ($sector): void {
                $this->journal->deleted('contest_sector', $sector, self::JOURNAL_FIELDS);
                $sector->delete();
            });
        } catch (QueryException $exception) {
            if ($exception->getCode() === '23503') {
                throw new TerritoryInUseException("Impossible de supprimer le secteur « {$sector->code} » : des réservations ou des photos y sont rattachées.");
            }
            throw $exception;
        }
    }

    /**
     * @return Collection<int, SectorVersion>
     */
    public function versions(Sector $sector): Collection
    {
        return SectorVersion::query()
            ->where('sector_id', $sector->id)
            ->select('id', 'sector_id', 'version', 'created_by', 'created_at')
            ->selectRaw('ST_AsGeoJSON(geometry, ?) AS geometry_geojson', [GeometrySql::PRECISION])
            ->selectRaw('ST_Area(geometry::geography) AS area_m2')
            ->with('author:id,name')
            ->orderByDesc('version')
            ->get();
    }

    /**
     * Sectors as a GeoJSON FeatureCollection for the map.
     *
     * @return array{type: string, features: list<array<string, mixed>>}
     */
    public function featureCollection(?int $cityId, bool $includeUnpublished): array
    {
        $rows = $this->query($includeUnpublished)
            ->when($cityId, fn (Builder $query, int $id) => $query->where('city_id', $id))
            ->selectRaw('ST_AsGeoJSON(contest_sectors.geometry, ?) AS geometry_geojson', [GeometrySql::PRECISION])
            ->orderBy('code')
            ->get();

        return [
            'type' => 'FeatureCollection',
            'features' => $rows->map(fn (Sector $sector): array => [
                'type' => 'Feature',
                'id' => $sector->id,
                'geometry' => GeometrySql::decode($sector->getAttribute('geometry_geojson')),
                'properties' => [
                    'id' => $sector->id,
                    'code' => $sector->code,
                    'name' => $sector->name,
                    'city_id' => $sector->city_id,
                    'capacity' => $sector->capacity,
                    'status' => $sector->status->value,
                ],
            ])->all(),
        ];
    }

    /**
     * @return Builder<Sector>
     */
    private function query(bool $includeUnpublished): Builder
    {
        return Sector::query()
            ->select('contest_sectors.*')
            ->selectRaw('ST_Area(contest_sectors.geometry::geography) AS area_m2')
            ->with('district:id,name')
            ->when(! $includeUnpublished, fn (Builder $query) => $query->where('status', SectorStatus::Published->value));
    }

    /**
     * @param  array<string, mixed>  $geometry
     */
    private function sameOutline(int $sectorId, array $geometry): bool
    {
        return (bool) DB::selectOne(
            'SELECT ST_Equals(geometry, ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326))) AS same FROM contest_sectors WHERE id = ?',
            [json_encode($geometry, JSON_THROW_ON_ERROR), $sectorId],
        )?->same;
    }

    private function snapshotVersion(int $sectorId, User $actor): void
    {
        DB::insert(
            'INSERT INTO contest_sector_versions (sector_id, version, geometry, created_by, created_at)
             SELECT id, version, geometry, ?, now() FROM contest_sectors WHERE id = ?',
            [$actor->id, $sectorId],
        );
    }
}
