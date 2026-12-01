<?php

namespace App\Modules\UrbanInfrastructure\Models;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use Database\Factories\FacilityFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * Public facility. The `location` point is written by FacilityService and read
 * through withCoordinates(); its administrative areas are computed by PostGIS.
 *
 * @property int $id
 * @property string|null $name
 * @property FacilityCategory $category
 * @property string|null $subcategory
 * @property string|null $description
 * @property string|null $address
 * @property DataStatus $data_status
 * @property string|null $source
 * @property string|null $external_ref
 * @property array<string, mixed>|null $metadata
 * @property float|null $longitude
 * @property float|null $latitude
 * @property string|null $region_ref
 * @property string|null $district_ref
 * @property string|null $neighborhood_ref
 */
#[Fillable(['name', 'category', 'subcategory', 'description', 'address', 'data_status', 'source', 'external_ref', 'metadata'])]
#[Hidden(['location'])]
#[UseFactory(FacilityFactory::class)]
class Facility extends Model
{
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => FacilityCategory::class,
            'data_status' => DataStatus::class,
            'metadata' => 'array',
            'longitude' => 'float',
            'latitude' => 'float',
        ];
    }

    /**
     * Columns without the raw point, plus its longitude / latitude.
     */
    #[Scope]
    protected function withCoordinates(Builder $query): void
    {
        $columns = ['id', 'name', 'category', 'subcategory', 'description', 'address', 'data_status', 'source', 'external_ref', 'metadata', 'created_at', 'updated_at'];

        $query
            ->select(array_map(fn (string $column): string => "facilities.{$column}", $columns))
            ->selectRaw('ST_X(facilities.location) AS longitude, ST_Y(facilities.location) AS latitude');
    }

    /**
     * Administrative areas containing the facility, computed from the current boundaries.
     * The smallest containing area wins when boundaries overlap.
     */
    #[Scope]
    protected function withAreas(Builder $query): void
    {
        foreach (GeoLevel::cases() as $level) {
            $table = $level->table();
            $query->selectRaw(
                "(SELECT json_build_object('id', area.id, 'name', area.name, 'code', area.code)
                  FROM {$table} AS area
                  WHERE area.geometry IS NOT NULL AND ST_Covers(area.geometry, facilities.location)
                  ORDER BY ST_Area(area.geometry) LIMIT 1) AS {$level->value}_ref"
            );
        }
    }

    /**
     * Facilities located inside the given administrative area.
     */
    #[Scope]
    protected function withinArea(Builder $query, GeoLevel $level, int $areaId): void
    {
        $query->whereExists(fn ($sub) => $sub
            ->selectRaw('1')
            ->from("{$level->table()} AS area")
            ->where('area.id', $areaId)
            ->whereRaw('ST_Covers(area.geometry, facilities.location)'));
    }
}
