<?php

namespace Database\Factories;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestSchool;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Test fixtures only — synthetic schools, never used to seed real data.
 *
 * @extends Factory<ContestSchool>
 */
class ContestSchoolFactory extends Factory
{
    protected $model = ContestSchool::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Test école '.fake()->unique()->numerify('###'),
            'city_id' => ContestCity::factory(),
            'district_id' => null,
            'facility_id' => null,
            'source' => null,
        ];
    }
}
