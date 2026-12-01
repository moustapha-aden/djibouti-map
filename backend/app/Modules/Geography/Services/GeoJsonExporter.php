<?php

namespace App\Modules\Geography\Services;

use App\Modules\Geography\Enums\GeoLevel;
use Illuminate\Support\Facades\DB;

/**
 * Serialises the areas of a level as a GeoJSON FeatureCollection for MapLibre.
 * Areas without geometry are not features: they are reported as missing data elsewhere.
 */
final class GeoJsonExporter
{
    /** Coordinate precision: 6 decimals ≈ 0.1 m. */
    private const PRECISION = 6;

    /**
     * @return array{type: string, features: list<array<string, mixed>>}
     */
    public function featureCollection(GeoLevel $level): array
    {
        $parentKey = $level->parentKey();

        $rows = DB::table($level->table())
            ->whereNotNull('geometry')
            ->select(array_filter(['id', 'name', 'code', 'data_status', $parentKey]))
            ->selectRaw('ST_AsGeoJSON(geometry, ?) AS geojson', [self::PRECISION])
            ->orderBy('id')
            ->get();

        return [
            'type' => 'FeatureCollection',
            'features' => $rows->map(fn (object $row): array => [
                'type' => 'Feature',
                'id' => $row->id,
                'geometry' => json_decode($row->geojson, true, flags: JSON_THROW_ON_ERROR),
                'properties' => [
                    'id' => $row->id,
                    'level' => $level->value,
                    'name' => $row->name,
                    'code' => $row->code,
                    'data_status' => $row->data_status,
                    'parent_id' => $parentKey ? $row->{$parentKey} : null,
                ],
            ])->all(),
        ];
    }
}
