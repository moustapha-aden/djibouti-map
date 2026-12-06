<?php

namespace App\Modules\ContestCore\Http\Resources;

use App\Modules\ContestCore\Models\ContestSchool;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ContestSchool
 */
class ContestSchoolResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $longitude = $this->getAttribute('longitude');

        return [
            'id' => $this->id,
            'name' => $this->name,
            'city_id' => $this->city_id,
            'district' => $this->district ? ['id' => $this->district->id, 'name' => $this->district->name] : null,
            'facility_id' => $this->facility_id,
            'location' => $longitude !== null ? ['longitude' => (float) $longitude, 'latitude' => (float) $this->getAttribute('latitude')] : null,
            'source' => $this->source,
        ];
    }
}
