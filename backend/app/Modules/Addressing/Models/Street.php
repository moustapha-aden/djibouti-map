<?php

namespace App\Modules\Addressing\Models;

use App\Modules\Addressing\Enums\StreetStatus;
use Database\Factories\StreetFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * The PostGIS `geometry` column is never hydrated as raw WKB: it is read with
 * ST_AsGeoJSON (scope withGeometry) and written by StreetService.
 *
 * @property int $id
 * @property string $name
 * @property string $code
 * @property string|null $description
 * @property StreetStatus $status
 * @property string|null $source
 * @property int|null $created_by
 * @property bool|null $has_geometry
 * @property string|null $geometry_geojson
 * @property float|null $length_m
 */
#[Fillable(['name', 'code', 'description', 'status', 'source'])]
#[Hidden(['geometry'])]
#[UseFactory(StreetFactory::class)]
class Street extends Model
{
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => StreetStatus::class,
            'has_geometry' => 'boolean',
            'length_m' => 'float',
        ];
    }

    /**
     * @return HasMany<Address, $this>
     */
    public function addresses(): HasMany
    {
        return $this->hasMany(Address::class);
    }

    /** Attribute columns without the raw geometry, plus a `has_geometry` flag. */
    #[Scope]
    protected function summaryColumns(Builder $query): void
    {
        $columns = ['id', 'name', 'code', 'description', 'status', 'source', 'created_by', 'created_at', 'updated_at'];
        $query
            ->select(array_map(fn (string $column): string => "streets.{$column}", $columns))
            ->selectRaw('(streets.geometry IS NOT NULL) AS has_geometry');
    }

    /** GeoJSON geometry and length in metres (geodesic). */
    #[Scope]
    protected function withGeometry(Builder $query): void
    {
        $query->selectRaw('ST_AsGeoJSON(streets.geometry, 7) AS geometry_geojson')
            ->selectRaw('ST_Length(streets.geometry::geography) AS length_m');
    }
}
