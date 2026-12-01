<?php

namespace Database\Factories;

use App\Modules\Districts\Models\District;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Regions\Models\Region;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;

/**
 * Test fixtures only — synthetic names and squares, never used to seed real data.
 *
 * @extends Factory<District>
 */
class DistrictFactory extends Factory
{
    protected $model = District::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'region_id' => Region::factory(),
            'name' => 'Test district '.fake()->unique()->numerify('###'),
            'code' => 'TEST-'.strtoupper(fake()->unique()->bothify('??###')),
            'description' => null,
            'data_status' => DataStatus::Pending,
            'source' => null,
        ];
    }

    /**
     * Adds a synthetic square geometry (test fixture) of `size` degrees at (lng, lat).
     */
    public function withSquare(float $lng = 43.14, float $lat = 11.58, float $size = 0.01): static
    {
        return $this->afterCreating(function (District $area) use ($lng, $lat, $size): void {
            DB::update(
                'UPDATE districts SET geometry = ST_Multi(ST_MakeEnvelope(?, ?, ?, ?, 4326)) WHERE id = ?',
                [$lng, $lat, $lng + $size, $lat + $size, $area->id],
            );
        });
    }
}
