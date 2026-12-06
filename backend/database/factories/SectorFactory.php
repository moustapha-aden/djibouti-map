<?php

namespace Database\Factories;

use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Enums\SectorStatus;
use App\Modules\ContestTerritory\Models\Sector;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;

/**
 * Test fixtures only — synthetic square sectors, never used to seed real data.
 *
 * @extends Factory<Sector>
 */
class SectorFactory extends Factory
{
    protected $model = Sector::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'code' => 'TST-'.strtoupper(fake()->unique()->bothify('??##')),
            'name' => 'Test secteur '.fake()->unique()->numerify('###'),
            'city_id' => ContestCity::factory(),
            'district_id' => null,
            'capacity' => 5,
            'status' => SectorStatus::Draft,
            'geometry' => self::squareExpression(43.14, 11.58, 0.005),
        ];
    }

    /** Like SectorService: every sector has the snapshot of its current version. */
    public function configure(): static
    {
        return $this->afterCreating(function (Sector $sector): void {
            DB::insert(
                'INSERT INTO contest_sector_versions (sector_id, version, geometry, created_at)
                 SELECT id, version, geometry, now() FROM contest_sectors WHERE id = ?',
                [$sector->id],
            );
        });
    }

    public function published(): static
    {
        return $this->state(fn (): array => ['status' => SectorStatus::Published]);
    }

    /** Synthetic square of `size` degrees at (lng, lat). */
    public function square(float $lng, float $lat, float $size = 0.005): static
    {
        return $this->state(fn (): array => ['geometry' => self::squareExpression($lng, $lat, $size)]);
    }

    private static function squareExpression(float $lng, float $lat, float $size): mixed
    {
        return DB::raw(sprintf('ST_MakeEnvelope(%.8F, %.8F, %.8F, %.8F, 4326)', $lng, $lat, $lng + $size, $lat + $size));
    }
}
