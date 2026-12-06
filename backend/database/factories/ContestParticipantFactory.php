<?php

namespace Database\Factories;

use App\Models\User;
use App\Modules\ContestCore\Enums\GuardianConsentStatus;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Test fixtures only — synthetic participants, never used to seed real data.
 *
 * @extends Factory<ContestParticipant>
 */
class ContestParticipantFactory extends Factory
{
    protected $model = ContestParticipant::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory()->participant(),
            'first_name' => fake()->firstName(),
            'last_name' => fake()->lastName(),
            'birth_date' => now()->subYears(25)->toDateString(),
            'city_id' => ContestCity::factory()->open(),
            'school_id' => null,
            'pseudonym' => 'P-'.fake()->unique()->bothify('??####'),
            'rules_version' => 'test',
            'rules_accepted_at' => now(),
            'guardian_phone' => null,
            'guardian_consent_status' => GuardianConsentStatus::NotRequired,
        ];
    }

    /** Minor waiting for the parent's consent. */
    public function minor(): static
    {
        return $this->state(fn (): array => [
            'birth_date' => now()->subYears(15)->toDateString(),
            'guardian_phone' => '+25377'.fake()->numerify('######'),
            'guardian_consent_status' => GuardianConsentStatus::Pending,
        ]);
    }
}
