<?php

namespace Database\Factories;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Districts\Models\District;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Test fixtures only — a synthetic district (square outline) in the region of the city,
 * never used to seed real data.
 *
 * @extends Factory<ContestCommune>
 */
class ContestCommuneFactory extends Factory
{
    protected $model = ContestCommune::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'city_id' => ContestCity::factory(),
            'district_id' => fn (array $attributes): int => self::district((int) $attributes['city_id'], 43.14, 11.58, 0.005),
            'capacity' => 5,
            'is_open' => false,
        ];
    }

    public function open(): static
    {
        return $this->state(fn (): array => ['is_open' => true]);
    }

    /** Synthetic square district of `size` degrees at (lng, lat). */
    public function square(float $lng, float $lat, float $size = 0.005): static
    {
        return $this->state(fn (): array => [
            'district_id' => fn (array $attributes): int => self::district((int) $attributes['city_id'], $lng, $lat, $size),
        ]);
    }

    private static function district(int $cityId, float $lng, float $lat, float $size): int
    {
        $regionId = ContestCity::query()->whereKey($cityId)->value('region_id');

        return District::factory()->withSquare($lng, $lat, $size)->create(['region_id' => $regionId])->id;
    }
}
