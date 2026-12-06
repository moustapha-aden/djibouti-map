<?php

namespace App\Modules\Addressing\Http\Resources;

use App\Modules\Addressing\Models\Street;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Street
 */
class StreetResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'code' => $this->code,
            'description' => $this->description,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'source' => $this->source,
            'has_geometry' => (bool) $this->has_geometry,
            'geometry' => $this->when($this->geometry_geojson !== null, fn () => json_decode((string) $this->geometry_geojson, true)),
            'length_m' => $this->when($this->length_m !== null, fn () => round((float) $this->length_m, 1)),
            'addresses_count' => $this->addresses_count ?? 0,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
