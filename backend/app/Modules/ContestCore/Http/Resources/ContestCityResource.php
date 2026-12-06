<?php

namespace App\Modules\ContestCore\Http\Resources;

use App\Modules\ContestCore\Models\ContestCity;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ContestCity
 */
class ContestCityResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->display_name,
            'region_id' => $this->region_id,
            'region_name' => $this->region?->name,
            'registration_open' => $this->registration_open,
            'communes_count' => $this->whenCounted('communes'),
            'schools_count' => $this->whenCounted('schools'),
            'published_sectors_count' => $this->whenCounted('published_sectors'),
            // Every sector, drafts included: contest staff only (see the controller).
            'sectors_count' => $this->whenCounted('sectors'),
        ];
    }
}
