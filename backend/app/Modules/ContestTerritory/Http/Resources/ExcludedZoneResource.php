<?php

namespace App\Modules\ContestTerritory\Http\Resources;

use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\ContestTerritory\Support\GeometrySql;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ExcludedZone
 */
class ExcludedZoneResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $area = $this->getAttribute('area_m2');

        return [
            'id' => $this->id,
            'name' => $this->name,
            'reason' => $this->reason->value,
            'reason_label' => $this->reason->label(),
            'city_id' => $this->city_id,
            'area_m2' => $area !== null ? (int) round((float) $area) : null,
            'geometry' => GeometrySql::decode($this->getAttribute('geometry_geojson')),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
