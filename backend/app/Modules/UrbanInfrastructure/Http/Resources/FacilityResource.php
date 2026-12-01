<?php

namespace App\Modules\UrbanInfrastructure\Http\Resources;

use App\Modules\Geography\Enums\GeoLevel;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Facility
 */
class FacilityResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Facility $facility */
        $facility = $this->resource;
        $attributes = $facility->getAttributes();

        return [
            'id' => $facility->id,
            'name' => $facility->name,
            'category' => $facility->category->value,
            'subcategory' => $facility->subcategory,
            'description' => $facility->description,
            'address' => $facility->address,
            'location' => ['longitude' => $facility->longitude, 'latitude' => $facility->latitude],
            'data_status' => $facility->data_status->value,
            'source' => $facility->source,
            'external_ref' => $facility->external_ref,
            'metadata' => $facility->metadata ?? (object) [],
            // Containing administrative areas (computed by PostGIS), details only.
            'areas' => $this->when(
                array_key_exists('region_ref', $attributes),
                fn (): array => collect(GeoLevel::cases())->mapWithKeys(fn (GeoLevel $level): array => [
                    $level->value => isset($attributes["{$level->value}_ref"])
                        ? json_decode($attributes["{$level->value}_ref"], true, flags: JSON_THROW_ON_ERROR)
                        : null,
                ])->all(),
            ),
            'created_at' => $facility->created_at?->toIso8601String(),
            'updated_at' => $facility->updated_at?->toIso8601String(),
        ];
    }
}
