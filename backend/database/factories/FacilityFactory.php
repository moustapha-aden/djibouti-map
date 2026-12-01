<?php

namespace Database\Factories;

use App\Modules\Geography\Enums\DataStatus;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;

/**
 * Test fixtures only — synthetic facilities, never used to seed real data.
 *
 * @extends Factory<Facility>
 */
class FacilityFactory extends Factory
{
    protected $model = Facility::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Test équipement '.fake()->unique()->numerify('###'),
            'category' => FacilityCategory::Education,
            'subcategory' => 'school',
            'data_status' => DataStatus::Pending,
            // Placeholder overwritten by at(): location is NOT NULL.
            'location' => DB::raw('ST_SetSRID(ST_MakePoint(43.145, 11.589), 4326)'),
        ];
    }

    /**
     * Places the synthetic facility at (lng, lat).
     */
    public function at(float $lng, float $lat): static
    {
        return $this->state(fn (): array => [
            'location' => DB::raw(sprintf('ST_SetSRID(ST_MakePoint(%.8F, %.8F), 4326)', $lng, $lat)),
        ]);
    }
}
