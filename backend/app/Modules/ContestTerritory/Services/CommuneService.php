<?php

namespace App\Modules\ContestTerritory\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\ContestTerritory\Support\GeometrySql;
use App\Modules\Districts\Models\District;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Communes of the contest: every district of a contest city's region. The contest adds the
 * number of places and the opening; the outline and the neighbourhoods are those of the map.
 */
class CommuneService
{
    public const DEFAULT_CAPACITY = 10;

    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Districts of the contest cities with their contest settings and places taken. Without
     * `$all`, only the open communes (what participants and visitors see).
     *
     * @return list<array{district_id: int, commune_id: int|null, city_id: int, city_name: string, name: string, capacity: int|null, is_open: bool, taken: int, remaining: int|null, neighborhoods_count: int, has_geometry: bool, geometry?: array<string, mixed>|null}>
     */
    public function list(?int $cityId, bool $all, bool $withGeometry = false): array
    {
        $rows = DB::select(
            'SELECT d.id AS district_id, cc.id AS commune_id, c.id AS city_id, c.display_name AS city_name, d.name,
                    cc.capacity, COALESCE(cc.is_open, false) AS is_open, d.geometry IS NOT NULL AS has_geometry,
                    (SELECT COALESCE(SUM(r.places), 0) FROM contest_reservations r WHERE r.commune_id = cc.id) AS taken,
                    (SELECT count(*) FROM neighborhoods n WHERE n.district_id = d.id) AS neighborhoods_count'
                .($withGeometry ? ', ST_AsGeoJSON(d.geometry, ?) AS geometry_geojson' : '').'
             FROM districts d
             JOIN contest_cities c ON c.region_id = d.region_id
             LEFT JOIN contest_communes cc ON cc.district_id = d.id
             WHERE (?::bigint IS NULL OR c.id = ?)'.($all ? '' : ' AND cc.is_open IS TRUE').'
             ORDER BY c.display_name, d.name',
            [...($withGeometry ? [GeometrySql::PRECISION] : []), $cityId, $cityId],
        );

        return array_map(function (object $row) use ($withGeometry): array {
            $capacity = $row->capacity !== null ? (int) $row->capacity : null;
            $item = [
                'district_id' => (int) $row->district_id,
                'commune_id' => $row->commune_id !== null ? (int) $row->commune_id : null,
                'city_id' => (int) $row->city_id,
                'city_name' => $row->city_name,
                'name' => $row->name,
                'capacity' => $capacity,
                'is_open' => (bool) $row->is_open,
                'taken' => (int) $row->taken,
                'remaining' => $capacity !== null ? max(0, $capacity - (int) $row->taken) : null,
                'neighborhoods_count' => (int) $row->neighborhoods_count,
                'has_geometry' => (bool) $row->has_geometry,
            ];
            if ($withGeometry) {
                $item['geometry'] = GeometrySql::decode($row->geometry_geojson);
            }

            return $item;
        }, $rows);
    }

    /**
     * GeoJSON of the communes (outline = district geometry), for the maps.
     *
     * @return array{type: string, features: list<array{type: string, properties: array<string, mixed>, geometry: array<string, mixed>|null}>}
     */
    public function featureCollection(?int $cityId, bool $all): array
    {
        return [
            'type' => 'FeatureCollection',
            'features' => array_map(function (array $commune): array {
                $geometry = $commune['geometry'];
                unset($commune['geometry']);

                return ['type' => 'Feature', 'properties' => $commune, 'geometry' => $geometry];
            }, $this->list($cityId, $all, withGeometry: true)),
        ];
    }

    /**
     * Places and opening of a commune (created on its first change). Journaled.
     *
     * @param  array{capacity?: int, is_open?: bool}  $data
     */
    public function update(District $district, array $data, User $actor): ContestCommune
    {
        $city = ContestCity::query()->where('region_id', $district->region_id)->first();
        if ($city === null) {
            throw new HttpException(404, 'Cette commune n\'appartient à aucune ville du concours.');
        }

        return DB::transaction(function () use ($district, $city, $data, $actor): ContestCommune {
            $commune = ContestCommune::query()->where('district_id', $district->id)->lockForUpdate()->first();
            $before = $commune?->only(['capacity', 'is_open']) ?? ['capacity' => null, 'is_open' => false];
            $commune ??= new ContestCommune(['city_id' => $city->id, 'district_id' => $district->id, 'capacity' => self::DEFAULT_CAPACITY, 'is_open' => false]);
            $commune->fill($data);

            if (($data['is_open'] ?? false) && ! District::query()->whereKey($district->id)->whereNotNull('geometry')->exists()) {
                throw ValidationException::withMessages(['is_open' => 'Cette commune n\'a pas de limites sur la carte : elle ne peut pas être ouverte au concours.']);
            }
            if ($commune->exists) {
                $taken = (int) $commune->reservations()->sum('places');
                if ($commune->capacity < $taken) {
                    throw ValidationException::withMessages(['capacity' => "{$taken} place(s) sont déjà réservées : la capacité ne peut pas être inférieure."]);
                }
            }

            $changes = AuditLogger::diff($before, $commune->only(['capacity', 'is_open']), array_keys($data));
            $commune->updated_by = $actor->id;
            $commune->save();
            if ($changes !== []) {
                $this->audit->record('updated', 'contest_commune', $commune->id, $district->name, $changes, actor: $actor);
            }

            return $commune;
        });
    }
}
