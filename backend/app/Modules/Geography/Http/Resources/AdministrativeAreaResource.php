<?php

namespace App\Modules\Geography\Http\Resources;

use App\Modules\Geography\Models\AdministrativeArea;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Uniform JSON shape for regions, districts and neighborhoods.
 *
 * @mixin AdministrativeArea
 */
class AdministrativeAreaResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var AdministrativeArea $area */
        $area = $this->resource;
        $level = $area::level();
        $parentRelation = $level->parentRelation();
        $childCountAttribute = $level->childRelation() ? $level->childRelation().'_count' : null;
        $attributes = $area->getAttributes();

        return [
            'id' => $area->id,
            'level' => $level->value,
            'name' => $area->name,
            'code' => $area->code,
            'description' => $area->description,
            'data_status' => $area->data_status->value,
            'source' => $area->source,
            'has_geometry' => (bool) $area->has_geometry,
            'parent' => $parentRelation && $area->relationLoaded($parentRelation) && $area->{$parentRelation}
                ? [
                    'id' => $area->{$parentRelation}->id,
                    'level' => $level->parent()->value,
                    'name' => $area->{$parentRelation}->name,
                    'code' => $area->{$parentRelation}->code,
                ]
                : null,
            'children_count' => $childCountAttribute ? (int) ($attributes[$childCountAttribute] ?? 0) : null,
            'area_km2' => $this->when(
                array_key_exists('area_km2', $attributes),
                fn (): ?float => $area->area_km2 === null ? null : round($area->area_km2, 3),
            ),
            'bbox' => $this->when(
                array_key_exists('bbox_west', $attributes),
                fn (): ?array => $area->bbox_west === null
                    ? null
                    : [$area->bbox_west, $area->bbox_south, $area->bbox_east, $area->bbox_north],
            ),
            // Known position [longitude, latitude] (e.g. OSM place), independent of the boundary.
            'label_point' => $this->when(
                array_key_exists('label_lon', $attributes),
                fn (): ?array => $area->label_lon === null ? null : [$area->label_lon, $area->label_lat],
            ),
            // Share (0–1) of the area lying inside its parent; null without both geometries.
            'parent_coverage' => $this->when(
                array_key_exists('parent_coverage', $attributes),
                fn (): ?float => $area->parent_coverage === null ? null : round($area->parent_coverage, 4),
            ),
            'geometry' => $this->when(
                array_key_exists('geometry_geojson', $attributes),
                fn (): ?array => $area->geometry_geojson === null
                    ? null
                    : json_decode($area->geometry_geojson, true, flags: JSON_THROW_ON_ERROR),
            ),
            'created_at' => $area->created_at?->toIso8601String(),
            'updated_at' => $area->updated_at?->toIso8601String(),
        ];
    }
}
