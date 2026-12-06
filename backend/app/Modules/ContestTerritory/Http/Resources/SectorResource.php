<?php

namespace App\Modules\ContestTerritory\Http\Resources;

use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\ContestTerritory\Support\GeometrySql;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Sector
 */
class SectorResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $geojson = $this->getAttribute('geometry_geojson');
        $area = $this->getAttribute('area_m2');

        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'city_id' => $this->city_id,
            'district' => $this->district ? ['id' => $this->district->id, 'name' => $this->district->name] : null,
            'capacity' => $this->capacity,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'version' => $this->version,
            'area_m2' => $area !== null ? (int) round((float) $area) : null,
            'geometry' => $this->when($geojson !== null, fn () => GeometrySql::decode($geojson)),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
