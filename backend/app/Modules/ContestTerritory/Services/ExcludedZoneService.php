<?php

namespace App\Modules\ContestTerritory\Services;

use App\Models\User;
use App\Modules\Administration\Services\RecordJournal;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\ContestTerritory\Support\GeometrySql;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Excluded zones (airport, port, military sites…): drawn and re-drawn by the cartographers.
 */
class ExcludedZoneService
{
    /** @var list<string> */
    public const JOURNAL_FIELDS = ['name', 'reason', 'city_id'];

    public function __construct(private readonly RecordJournal $journal) {}

    /**
     * @return Collection<int, ExcludedZone>
     */
    public function list(?int $cityId): Collection
    {
        return $this->query()
            // A zone without city applies everywhere: it is listed with every city.
            ->when($cityId, fn (Builder $query, int $id) => $query->where(fn (Builder $query) => $query->where('city_id', $id)->orWhereNull('city_id')))
            ->orderBy('name')
            ->get();
    }

    public function find(int $id): ExcludedZone
    {
        return $this->query()->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(array $data, User $actor): ExcludedZone
    {
        return DB::transaction(function () use ($data, $actor): ExcludedZone {
            $zone = new ExcludedZone(collect($data)->except('geometry')->all());
            $zone->setAttribute('geometry', GeometrySql::fromGeoJson($data['geometry'], multi: true));
            $zone->setAttribute('created_by', $actor->id);
            $zone->setAttribute('updated_by', $actor->id);
            $zone->save();
            $this->journal->created('contest_excluded_zone', $this->find($zone->id), self::JOURNAL_FIELDS, true);

            return $this->find($zone->id);
        });
    }

    /**
     * @param  array<string, mixed>  $data  `geometry` absent = outline unchanged.
     */
    public function update(ExcludedZone $zone, array $data, User $actor): ExcludedZone
    {
        return DB::transaction(function () use ($zone, $data, $actor): ExcludedZone {
            $before = $zone->getAttributes();
            $zone->fill(collect($data)->except('geometry')->all());
            $zone->setAttribute('updated_by', $actor->id);
            if (isset($data['geometry'])) {
                $zone->setAttribute('geometry', GeometrySql::fromGeoJson($data['geometry'], multi: true));
            }
            $zone->save();
            $this->journal->updated('contest_excluded_zone', $before, $this->find($zone->id), $data, self::JOURNAL_FIELDS, isset($data['geometry']) ? 'modifiée' : null);

            return $this->find($zone->id);
        });
    }

    public function delete(ExcludedZone $zone): void
    {
        DB::transaction(function () use ($zone): void {
            $this->journal->deleted('contest_excluded_zone', $zone, self::JOURNAL_FIELDS);
            $zone->delete();
        });
    }

    /**
     * @return array{type: string, features: list<array<string, mixed>>}
     */
    public function featureCollection(?int $cityId): array
    {
        return [
            'type' => 'FeatureCollection',
            'features' => $this->list($cityId)->map(fn (ExcludedZone $zone): array => [
                'type' => 'Feature',
                'id' => $zone->id,
                'geometry' => GeometrySql::decode($zone->getAttribute('geometry_geojson')),
                'properties' => ['id' => $zone->id, 'name' => $zone->name, 'reason' => $zone->reason->value],
            ])->all(),
        ];
    }

    /**
     * @return Builder<ExcludedZone>
     */
    private function query(): Builder
    {
        return ExcludedZone::query()
            ->select('contest_excluded_zones.*')
            ->selectRaw('ST_AsGeoJSON(geometry, ?) AS geometry_geojson', [GeometrySql::PRECISION])
            ->selectRaw('ST_Area(geometry::geography) AS area_m2');
    }
}
