<?php

namespace Database\Factories;

use App\Modules\ContestTerritory\Enums\ExclusionReason;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;

/**
 * Test fixtures only — synthetic excluded zones, never used to seed real data.
 *
 * @extends Factory<ExcludedZone>
 */
class ExcludedZoneFactory extends Factory
{
    protected $model = ExcludedZone::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Test zone '.fake()->unique()->numerify('###'),
            'reason' => ExclusionReason::Other,
            'city_id' => null,
            'geometry' => DB::raw('ST_Multi(ST_MakeEnvelope(43.20, 11.60, 43.21, 11.61, 4326))'),
        ];
    }

    /** Synthetic square of `size` degrees at (lng, lat). */
    public function square(float $lng, float $lat, float $size = 0.005): static
    {
        return $this->state(fn (): array => [
            'geometry' => DB::raw(sprintf('ST_Multi(ST_MakeEnvelope(%.8F, %.8F, %.8F, %.8F, 4326))', $lng, $lat, $lng + $size, $lat + $size)),
        ]);
    }
}
