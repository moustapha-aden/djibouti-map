<?php

namespace Database\Factories;

use App\Modules\Addressing\Enums\StreetStatus;
use App\Modules\Addressing\Models\Street;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;

/**
 * Synthetic test streets (not real Djibouti streets).
 *
 * @extends Factory<Street>
 */
class StreetFactory extends Factory
{
    protected $model = Street::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Rue test '.fake()->unique()->numberBetween(1, 99999),
            'code' => 'RT-'.fake()->unique()->bothify('####??'),
            'status' => StreetStatus::Proposed,
        ];
    }

    public function validated(): static
    {
        return $this->state(['status' => StreetStatus::Validated, 'source' => 'Décision communale de test']);
    }

    /** Straight test segment starting at the given point. */
    public function withLine(float $lng = 43.14, float $lat = 11.58): static
    {
        return $this->afterCreating(function (Street $street) use ($lng, $lat): void {
            DB::update(
                'UPDATE streets SET geometry = ST_Multi(ST_SetSRID(ST_MakeLine(ST_MakePoint(?, ?), ST_MakePoint(?, ?)), 4326)) WHERE id = ?',
                [$lng, $lat, $lng + 0.002, $lat, $street->id],
            );
        });
    }
}
