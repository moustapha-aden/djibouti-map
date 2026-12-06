<?php

namespace App\Modules\ContestTerritory\Support;

use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Support\Facades\DB;

/**
 * SQL expressions turning a validated GeoJSON geometry into a 2D PostGIS geometry (SRID 4326).
 * The GeoJSON is quoted by PDO, never concatenated raw.
 */
final class GeometrySql
{
    /** Coordinate precision of the GeoJSON sent to the map: 6 decimals ≈ 0.1 m. */
    public const PRECISION = 6;

    /**
     * @param  array<string, mixed>  $geometry  Validated GeoJSON geometry.
     * @param  bool  $multi  Normalise to MultiPolygon (excluded zones).
     */
    public static function fromGeoJson(array $geometry, bool $multi = false): Expression
    {
        $quoted = DB::connection()->getPdo()->quote(json_encode($geometry, JSON_THROW_ON_ERROR));
        $sql = "ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON({$quoted}), 4326))";

        return DB::raw($multi ? "ST_Multi({$sql})" : $sql);
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function decode(?string $geojson): ?array
    {
        return $geojson === null ? null : json_decode($geojson, true, flags: JSON_THROW_ON_ERROR);
    }
}
