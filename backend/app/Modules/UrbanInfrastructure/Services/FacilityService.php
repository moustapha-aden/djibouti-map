<?php

namespace App\Modules\UrbanInfrastructure\Services;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Support\LikePattern;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Expression;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

final class FacilityService
{
    /**
     * @param  array{q?: string|null, categories?: list<string>, data_status?: string|null, area?: array{level: GeoLevel, id: int}|null, bbox?: array{float, float, float, float}|null}  $filters
     * @return LengthAwarePaginator<int, Facility>
     */
    public function paginate(array $filters, int $perPage): LengthAwarePaginator
    {
        return Facility::query()
            ->withCoordinates()
            ->when($filters['q'] ?? null, fn (Builder $query, string $search) => $query->where(fn (Builder $query) => $query
                ->whereLike('facilities.name', LikePattern::contains($search))
                ->orWhereLike('facilities.subcategory', LikePattern::contains($search))
                ->orWhereLike('facilities.address', LikePattern::contains($search))))
            ->when($filters['categories'] ?? [], fn (Builder $query, array $categories) => $query->whereIn('facilities.category', $categories))
            ->when($filters['data_status'] ?? null, fn (Builder $query, string $status) => $query->where('facilities.data_status', $status))
            ->when($filters['area'] ?? null, fn (Builder $query, array $area) => $query->withinArea($area['level'], $area['id']))
            ->when($filters['bbox'] ?? null, fn (Builder $query, array $bbox) => $query->whereRaw(
                'facilities.location && ST_MakeEnvelope(?, ?, ?, ?, 4326)',
                $bbox,
            ))
            // Named facilities first, alphabetically.
            ->orderByRaw('facilities.name IS NULL, facilities.name')
            ->orderBy('facilities.id')
            ->paginate($perPage);
    }

    /**
     * Facility with its coordinates and the administrative areas containing it.
     */
    public function find(int $id): Facility
    {
        return Facility::query()->withCoordinates()->withAreas()->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $attributes  Validated attributes, with `longitude` and `latitude`.
     */
    public function create(array $attributes): Facility
    {
        $facility = new Facility(Arr::except($attributes, ['longitude', 'latitude']));
        $facility->forceFill(['location' => $this->point($attributes['longitude'], $attributes['latitude'])]);
        $facility->save();

        return $this->find($facility->id);
    }

    /**
     * @param  array<string, mixed>  $attributes  Coordinates are optional (both or none).
     */
    public function update(Facility $facility, array $attributes): Facility
    {
        $facility->fill(Arr::except($attributes, ['longitude', 'latitude']));

        if (isset($attributes['longitude'], $attributes['latitude'])) {
            $facility->forceFill(['location' => $this->point($attributes['longitude'], $attributes['latitude'])]);
        }

        $facility->save();

        return $this->find($facility->id);
    }

    public function delete(Facility $facility): void
    {
        $facility->delete();
    }

    /**
     * @return array{total: int, by_category: array<string, int>, by_status: array<string, int>}
     */
    public function summary(): array
    {
        $byCategory = DB::table('facilities')->selectRaw('category, COUNT(*) AS total')->groupBy('category')->pluck('total', 'category');
        $byStatus = DB::table('facilities')->selectRaw('data_status, COUNT(*) AS total')->groupBy('data_status')->pluck('total', 'data_status');

        return [
            'total' => (int) $byCategory->sum(),
            'by_category' => collect(FacilityCategory::cases())
                ->mapWithKeys(fn (FacilityCategory $category): array => [$category->value => (int) ($byCategory[$category->value] ?? 0)])
                ->all(),
            'by_status' => collect(DataStatus::cases())
                ->mapWithKeys(fn (DataStatus $status): array => [$status->value => (int) ($byStatus[$status->value] ?? 0)])
                ->all(),
        ];
    }

    /**
     * Facilities as a GeoJSON FeatureCollection of points (WGS 84), optionally filtered by category.
     *
     * @param  list<string>  $categories
     * @return array{type: string, features: list<array<string, mixed>>}
     */
    public function featureCollection(array $categories = []): array
    {
        $rows = DB::table('facilities')
            ->select(['id', 'name', 'category', 'subcategory', 'data_status'])
            ->selectRaw('ST_X(location) AS longitude, ST_Y(location) AS latitude')
            ->when($categories !== [], fn ($query) => $query->whereIn('category', $categories))
            ->orderBy('id')
            ->get();

        return [
            'type' => 'FeatureCollection',
            'features' => $rows->map(fn (object $row): array => [
                'type' => 'Feature',
                'id' => $row->id,
                'geometry' => ['type' => 'Point', 'coordinates' => [round((float) $row->longitude, 6), round((float) $row->latitude, 6)]],
                'properties' => [
                    'id' => $row->id,
                    'name' => $row->name,
                    'category' => $row->category,
                    'subcategory' => $row->subcategory,
                    'data_status' => $row->data_status,
                ],
            ])->all(),
        ];
    }

    /**
     * WGS 84 point. Coordinates are validated floats, formatted (never interpolated as raw input).
     */
    public function point(float|int|string $longitude, float|int|string $latitude): Expression
    {
        return DB::raw(sprintf('ST_SetSRID(ST_MakePoint(%.8F, %.8F), 4326)', (float) $longitude, (float) $latitude));
    }
}
