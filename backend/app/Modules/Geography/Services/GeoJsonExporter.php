<?php

namespace App\Modules\Geography\Services;

use App\Modules\Geography\Enums\GeoLevel;
use Illuminate\Support\Facades\DB;

/**
 * Serialises the areas of a level as a GeoJSON FeatureCollection for MapLibre.
 * Areas without boundary but with a known position are Point features (`position_only`),
 * so that they can be found on the map; areas with neither are not features.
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
            ->where(fn ($query) => $query->whereNotNull('geometry')->orWhereNotNull('label_point'))
            ->select(array_filter(['id', 'name', 'code', 'data_status', $parentKey]))
            ->selectRaw('ST_AsGeoJSON(COALESCE(geometry, label_point), ?) AS geojson, (geometry IS NULL) AS position_only', [self::PRECISION])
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
                    'position_only' => (bool) $row->position_only,
                ],
            ])->all(),
        ];
    }
}
