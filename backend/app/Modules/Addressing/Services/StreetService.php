<?php

namespace App\Modules\Addressing\Services;

use App\Modules\Addressing\Models\Street;
use App\Modules\Geography\Support\LikePattern;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

final class StreetService
{
    /**
     * @param  array{q?: string|null, status?: string|null}  $filters
     * @return Collection<int, Street>
     */
    public function list(array $filters = []): Collection
    {
        return Street::query()
            ->summaryColumns()
            ->withCount('addresses')
            ->when($filters['q'] ?? null, fn (Builder $query, string $search) => $query->where(
                fn (Builder $query) => $query->whereLike('streets.name', LikePattern::contains($search))->orWhereLike('streets.code', LikePattern::contains($search)),
            ))
            ->when($filters['status'] ?? null, fn (Builder $query, string $status) => $query->where('streets.status', $status))
            ->orderBy('streets.name')
            ->get();
    }

    public function find(int $id): Street
    {
        return Street::query()->summaryColumns()->withGeometry()->withCount('addresses')->findOrFail($id);
    }

    /**
     * @param  array<string, mixed>  $attributes  Validated attributes; `geometry` is a GeoJSON array or null.
     */
    public function create(array $attributes, ?int $createdBy): Street
    {
        $street = new Street(Arr::except($attributes, 'geometry'));
        $street->created_by = $createdBy;
        $street->save();
        if (array_key_exists('geometry', $attributes)) {
            $this->writeGeometry($street->id, $attributes['geometry']);
        }

        return $this->find($street->id);
    }

    /**
     * @param  array<string, mixed>  $attributes  Absent `geometry` = unchanged, null = removed.
     */
    public function update(Street $street, array $attributes): Street
    {
        $street->fill(Arr::except($attributes, 'geometry'));
        $street->save();
        if (array_key_exists('geometry', $attributes)) {
            $this->writeGeometry($street->id, $attributes['geometry']);
            $street->touch();
        }

        return $this->find($street->id);
    }

    /**
     * @throws ConflictHttpException when addresses still reference the street.
     */
    public function delete(Street $street): void
    {
        $count = $street->addresses()->count();
        if ($count > 0) {
            throw new ConflictHttpException("Impossible de supprimer « {$street->name} » : {$count} adresse(s) y sont rattachée(s).");
        }
        $street->delete();
    }

    /**
     * Streets with a geometry, as a GeoJSON FeatureCollection (WGS 84).
     *
     * @return array{type: string, features: list<array<string, mixed>>}
     */
    public function featureCollection(): array
    {
        $rows = DB::table('streets')
            ->whereNotNull('geometry')
            ->selectRaw('id, name, code, status, ST_AsGeoJSON(geometry, 7) AS geometry')
            ->orderBy('id')
            ->get();

        return [
            'type' => 'FeatureCollection',
            'features' => $rows->map(fn (object $row): array => [
                'type' => 'Feature',
                'id' => $row->id,
                'geometry' => json_decode($row->geometry, true),
                'properties' => ['id' => $row->id, 'name' => $row->name, 'code' => $row->code, 'status' => $row->status],
            ])->all(),
        ];
    }

    /**
     * @param  array<string, mixed>|null  $geometry  Validated LineString / MultiLineString, or null.
     */
    private function writeGeometry(int $id, ?array $geometry): void
    {
        if ($geometry === null) {
            DB::update('UPDATE streets SET geometry = NULL WHERE id = ?', [$id]);

            return;
        }
        DB::update(
            'UPDATE streets SET geometry = ST_Multi(ST_Force2D(ST_SetSRID(ST_GeomFromGeoJSON(?), 4326))) WHERE id = ?',
            [json_encode($geometry, JSON_THROW_ON_ERROR), $id],
        );
    }
}
