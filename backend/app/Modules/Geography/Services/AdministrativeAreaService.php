<?php

namespace App\Modules\Geography\Services;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Exceptions\AreaHasChildrenException;
use App\Modules\Geography\Models\AdministrativeArea;
use App\Modules\Geography\Support\LikePattern;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * CRUD logic shared by regions, districts and neighborhoods.
 * Concrete module services only declare their level.
 */
abstract class AdministrativeAreaService
{
    public function __construct(private readonly GeometryWriter $geometryWriter) {}

    abstract public function level(): GeoLevel;

    /**
     * @param  array{q?: string|null, data_status?: string|null, parent_id?: int|null}  $filters
     * @return Collection<int, AdministrativeArea>
     */
    public function list(array $filters = []): Collection
    {
        $level = $this->level();
        $table = $level->table();

        return $this->baseQuery()
            ->when($filters['q'] ?? null, function (Builder $query, string $search) use ($table): void {
                $query->where(function (Builder $query) use ($search, $table): void {
                    $query->whereLike("{$table}.name", LikePattern::contains($search))
                        ->orWhereLike("{$table}.code", LikePattern::contains($search));
                });
            })
            ->when($filters['data_status'] ?? null, fn (Builder $query, string $status) => $query->where("{$table}.data_status", $status))
            ->when(
                $level->parentKey() && isset($filters['parent_id']),
                fn (Builder $query) => $query->where("{$table}.{$level->parentKey()}", $filters['parent_id']),
            )
            ->orderBy("{$table}.name")
            ->get();
    }

    /**
     * Area with its geometry (GeoJSON), area, bounding box, parent and children count.
     */
    public function find(int $id): AdministrativeArea
    {
        return $this->baseQuery()->withSpatialData()->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $attributes  Validated attributes; `geometry` is a GeoJSON array or null.
     */
    public function create(array $attributes): AdministrativeArea
    {
        return DB::transaction(function () use ($attributes): AdministrativeArea {
            $modelClass = $this->level()->modelClass();
            $area = $modelClass::create(Arr::except($attributes, 'geometry'));

            if (array_key_exists('geometry', $attributes)) {
                $this->geometryWriter->write($this->level(), $area->id, $attributes['geometry']);
            }

            return $this->find($area->id);
        });
    }

    /**
     * @param  array<string, mixed>  $attributes  Absent `geometry` = unchanged, null = removed.
     */
    public function update(AdministrativeArea $area, array $attributes): AdministrativeArea
    {
        return DB::transaction(function () use ($area, $attributes): AdministrativeArea {
            $area->update(Arr::except($attributes, 'geometry'));

            if (array_key_exists('geometry', $attributes)) {
                $this->geometryWriter->write($this->level(), $area->id, $attributes['geometry']);
                $area->touch();
            }

            return $this->find($area->id);
        });
    }

    /**
     * @throws AreaHasChildrenException when children still reference the area.
     */
    public function delete(AdministrativeArea $area): void
    {
        $childRelation = $this->level()->childRelation();

        if ($childRelation !== null) {
            $childrenCount = $area->{$childRelation}()->count();
            if ($childrenCount > 0) {
                throw new AreaHasChildrenException($area, $childrenCount);
            }
        }

        $area->delete();
    }

    /**
     * @return Builder<AdministrativeArea>
     */
    protected function baseQuery(): Builder
    {
        $level = $this->level();
        $modelClass = $level->modelClass();

        return $modelClass::query()
            ->summaryColumns()
            ->when($level->parentRelation(), fn (Builder $query, string $relation) => $query->with($relation))
            ->when($level->childRelation(), fn (Builder $query, string $relation) => $query->withCount($relation));
    }
}
