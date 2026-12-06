<?php

namespace App\Modules\Geography\Models;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Common base of regions, districts and neighborhoods.
 *
 * The PostGIS `geometry` column is never hydrated as raw WKB: it is read through
 * the scopes below (ST_AsGeoJSON) and written by AdministrativeAreaService.
 *
 * @property int $id
 * @property string $name
 * @property string $code
 * @property string|null $description
 * @property DataStatus $data_status
 * @property string|null $source
 * @property bool|null $has_geometry
 * @property string|null $geometry_geojson
 * @property float|null $area_km2
 * @property float|null $bbox_west
 * @property float|null $bbox_south
 * @property float|null $bbox_east
 * @property float|null $bbox_north
 * @property float|null $parent_coverage
 * @property float|null $label_lon
 * @property float|null $label_lat
 */
abstract class AdministrativeArea extends Model
{
    use HasFactory;

    protected $hidden = ['geometry'];

    abstract public static function level(): GeoLevel;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'data_status' => DataStatus::class,
            'has_geometry' => 'boolean',
            'area_km2' => 'float',
            'bbox_west' => 'float',
            'bbox_south' => 'float',
            'bbox_east' => 'float',
            'bbox_north' => 'float',
            'parent_coverage' => 'float',
            'label_lon' => 'float',
            'label_lat' => 'float',
        ];
    }

    /**
     * Attribute columns without the raw geometry, plus a `has_geometry` flag.
     */
    #[Scope]
    protected function summaryColumns(Builder $query): void
    {
        $table = $this->getTable();
        $columns = ['id', 'name', 'code', 'description', 'data_status', 'source', 'created_at', 'updated_at'];

        if ($parentKey = static::level()->parentKey()) {
            $columns[] = $parentKey;
        }

        $query
            ->select(array_map(fn (string $column): string => "{$table}.{$column}", $columns))
            ->selectRaw("({$table}.geometry IS NOT NULL) AS has_geometry");
    }

    /**
     * Adds the geometry as GeoJSON, its geodesic area (km²), bounding box and,
     * for child levels, the share of its area lying inside its parent (parent_coverage).
     */
    #[Scope]
    protected function withSpatialData(Builder $query): void
    {
        $table = $this->getTable();
        $geometry = "{$table}.geometry";

        $query->selectRaw(
            "ST_AsGeoJSON({$geometry}, 7) AS geometry_geojson,
             ST_Area({$geometry}::geography) / 1000000 AS area_km2,
             ST_XMin({$geometry}) AS bbox_west, ST_YMin({$geometry}) AS bbox_south,
             ST_XMax({$geometry}) AS bbox_east, ST_YMax({$geometry}) AS bbox_north,
             ST_X({$table}.label_point) AS label_lon, ST_Y({$table}.label_point) AS label_lat"
        );

        $level = static::level();
        if ($parent = $level->parent()) {
            // 1 = entirely inside the parent; null when either geometry is missing.
            $query->selectRaw(
                "(SELECT ST_Area(ST_Intersection({$geometry}, parent.geometry)::geography)
                         / NULLIF(ST_Area({$geometry}::geography), 0)
                  FROM {$parent->table()} AS parent
                  WHERE parent.id = {$table}.{$level->parentKey()} AND parent.geometry IS NOT NULL) AS parent_coverage"
            );
        }
    }
}
