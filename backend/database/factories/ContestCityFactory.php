<?php

namespace Database\Factories;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\Regions\Models\Region;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Test fixtures only — synthetic cities, never used to seed real data.
 *
 * @extends Factory<ContestCity>
 */
class ContestCityFactory extends Factory
{
    protected $model = ContestCity::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'region_id' => Region::factory(),
            'display_name' => 'Test ville '.fake()->unique()->numerify('###'),
            'registration_open' => false,
        ];
    }

    public function open(): static
    {
        return $this->state(fn (): array => ['registration_open' => true]);
    }
}
