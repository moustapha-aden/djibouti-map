<?php

namespace App\Modules\Geography\Services;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\Geography\Support\LikePattern;
use Illuminate\Support\Facades\DB;

/**
 * Read-only queries spanning every administrative level: search and data coverage.
 */
final class GeographyQueryService
{
    /**
     * @return list<array{id: int, level: string, name: string, code: string, parent_name: string|null, has_geometry: bool}>
     */
    public function search(string $term, int $limitPerLevel = 8): array
    {
        $results = [];

        foreach (GeoLevel::cases() as $level) {
            $table = $level->table();
            $parent = $level->parent();

            $query = DB::table($table)
                ->select(["{$table}.id", "{$table}.name", "{$table}.code"])
                ->selectRaw("({$table}.geometry IS NOT NULL) AS has_geometry")
                ->where(fn ($query) => $query
                    ->whereLike("{$table}.name", LikePattern::contains($term))
                    ->orWhereLike("{$table}.code", LikePattern::contains($term)))
                ->orderByRaw("CASE WHEN {$table}.name ILIKE ? THEN 0 ELSE 1 END", [LikePattern::startsWith($term)])
                ->orderBy("{$table}.name")
                ->limit($limitPerLevel);

            if ($parent) {
                $query->leftJoin($parent->table(), "{$parent->table()}.id", '=', "{$table}.{$level->parentKey()}")
                    ->addSelect("{$parent->table()}.name AS parent_name");
            }

            foreach ($query->get() as $row) {
                $results[] = [
                    'id' => $row->id,
                    'level' => $level->value,
                    'name' => $row->name,
                    'code' => $row->code,
                    'parent_name' => $row->parent_name ?? null,
                    'has_geometry' => (bool) $row->has_geometry,
                ];
            }
        }

        return $results;
    }

    /**
     * Number of areas per level, how many have a geometry, and their data status.
     *
     * @return array<string, array{total: int, with_geometry: int, by_status: array<string, int>}>
     */
    public function summary(): array
    {
        $summary = [];

        foreach (GeoLevel::cases() as $level) {
            $statusCounts = collect(DataStatus::cases())
                ->map(fn (DataStatus $status): string => "COUNT(*) FILTER (WHERE data_status = '{$status->value}') AS {$status->value}")
                ->implode(', ');

            $row = DB::selectOne(
                "SELECT COUNT(*) AS total, COUNT(geometry) AS with_geometry, {$statusCounts} FROM {$level->table()}"
            );

            $summary[$level->value] = [
                'total' => (int) $row->total,
                'with_geometry' => (int) $row->with_geometry,
                'by_status' => collect(DataStatus::cases())
                    ->mapWithKeys(fn (DataStatus $status): array => [$status->value => (int) $row->{$status->value}])
                    ->all(),
            ];
        }

        return $summary;
    }
}
