<?php

namespace Database\Factories;

use App\Modules\Districts\Models\District;
use App\Modules\Geography\Enums\DataStatus;
use App\Modules\Neighborhoods\Models\Neighborhood;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;

/**
 * Test fixtures only — synthetic names and squares, never used to seed real data.
 *
 * @extends Factory<Neighborhood>
 */
class NeighborhoodFactory extends Factory
{
    protected $model = Neighborhood::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'district_id' => District::factory(),
            'name' => 'Test quartier '.fake()->unique()->numerify('###'),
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
        return $this->afterCreating(function (Neighborhood $area) use ($lng, $lat, $size): void {
            DB::update(
                'UPDATE neighborhoods SET geometry = ST_Multi(ST_MakeEnvelope(?, ?, ?, ?, 4326)) WHERE id = ?',
                [$lng, $lat, $lng + $size, $lat + $size, $area->id],
            );
        });
    }
}
