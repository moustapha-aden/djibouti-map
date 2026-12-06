<?php

namespace App\Modules\ContestTerritory\Services;

use Illuminate\Support\Facades\DB;

/**
 * Sectors overlapping another sector or an excluded zone (PostGIS). Shared edges and
 * slivers under MIN_AREA_M2 are ignored: two neighbouring sectors drawn along the same
 * street touch without overlapping.
 */
class OverlapDetector
{
    public const MIN_AREA_M2 = 1.0;

    /**
     * @return list<array{kind: string, sector: array{id: int, code: string, name: string}, other: array{id: int, code: string|null, name: string}, area_m2: float}>
     */
    public function overlaps(?int $cityId): array
    {
        $cityFilter = $cityId !== null ? 'AND a.city_id = ?' : '';
        $bindings = $cityId !== null ? [$cityId] : [];

        $sectors = DB::select(
            "SELECT * FROM (
                SELECT a.id AS sector_id, a.code AS sector_code, a.name AS sector_name,
                       b.id AS other_id, b.code AS other_code, b.name AS other_name,
                       ST_Area(ST_Intersection(a.geometry, b.geometry)::geography) AS area_m2
                FROM contest_sectors a
                JOIN contest_sectors b ON a.id < b.id AND ST_Intersects(a.geometry, b.geometry)
                WHERE true {$cityFilter}
             ) pairs WHERE area_m2 > ? ORDER BY sector_code, other_code",
            [...$bindings, self::MIN_AREA_M2],
        );

        $zones = DB::select(
            "SELECT * FROM (
                SELECT a.id AS sector_id, a.code AS sector_code, a.name AS sector_name,
                       z.id AS other_id, NULL AS other_code, z.name AS other_name,
                       ST_Area(ST_Intersection(a.geometry, z.geometry)::geography) AS area_m2
                FROM contest_sectors a
                JOIN contest_excluded_zones z ON ST_Intersects(a.geometry, z.geometry)
                WHERE true {$cityFilter}
             ) pairs WHERE area_m2 > ? ORDER BY sector_code, other_name",
            [...$bindings, self::MIN_AREA_M2],
        );

        $format = fn (string $kind) => fn (object $row): array => [
            'kind' => $kind,
            'sector' => ['id' => (int) $row->sector_id, 'code' => $row->sector_code, 'name' => $row->sector_name],
            'other' => ['id' => (int) $row->other_id, 'code' => $row->other_code, 'name' => $row->other_name],
            'area_m2' => round((float) $row->area_m2, 1),
        ];

        return [
            ...array_map($format('sector'), $sectors),
            ...array_map($format('excluded_zone'), $zones),
        ];
    }
}
