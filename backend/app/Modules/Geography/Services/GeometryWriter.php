<?php

namespace App\Modules\Geography\Services;

use App\Modules\Geography\Enums\GeoLevel;
use Illuminate\Support\Facades\DB;

/**
 * Persists validated GeoJSON geometries in PostGIS (SRID 4326).
 * Polygons are normalised to MultiPolygon so every column holds a single type,
 * and Z/M ordinates (common in QGIS or GPS exports) are dropped: the columns are 2D.
 */
final class GeometryWriter
{
    /**
     * @param  array<string, mixed>|null  $geometry  Validated GeoJSON geometry, or null to remove it.
     */
    public function write(GeoLevel $level, int $id, ?array $geometry): void
    {
        $table = $level->table();

        if ($geometry === null) {
            DB::update("UPDATE {$table} SET geometry = NULL WHERE id = ?", [$id]);

            return;
        }

        DB::update(
            "UPDATE {$table} SET geometry = ST_Multi(ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326))) WHERE id = ?",
            [json_encode($geometry, JSON_THROW_ON_ERROR), $id],
        );
    }
}
