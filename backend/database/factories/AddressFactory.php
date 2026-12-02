<?php

namespace Database\Factories;

use App\Models\User;
use App\Modules\Addressing\Enums\AddressStatus;
use App\Modules\Addressing\Models\Address;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Synthetic test addresses (not real surveys).
 *
 * @extends Factory<Address>
 */
class AddressFactory extends Factory
{
    protected $model = Address::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'number' => (string) fake()->numberBetween(1, 400),
        ];
    }

    public function configure(): static
    {
        return $this->afterMaking(function (Address $address): void {
            $address->client_uuid ??= (string) Str::uuid();
            $address->status ??= AddressStatus::Proposed;
            $address->surveyed_at ??= now();
            if ($address->getAttribute('location') === null) {
                $address->forceFill(['location' => DB::raw('ST_SetSRID(ST_MakePoint(43.145, 11.589), 4326)')]);
            }
        });
    }

    public function at(float $lng, float $lat): static
    {
        return $this->afterMaking(fn (Address $address) => $address->forceFill([
            'location' => DB::raw(sprintf('ST_SetSRID(ST_MakePoint(%.8F, %.8F), 4326)', $lng, $lat)),
        ]));
    }

    public function by(User $surveyor): static
    {
        return $this->afterMaking(fn (Address $address) => $address->surveyed_by = $surveyor->id);
    }

    public function validated(): static
    {
        return $this->afterMaking(function (Address $address): void {
            $address->status = AddressStatus::Validated;
            $address->validated_at = now();
        });
    }

    public function rejected(string $reason = 'Numéro illisible'): static
    {
        return $this->afterMaking(function (Address $address) use ($reason): void {
            $address->status = AddressStatus::Rejected;
            $address->rejection_reason = $reason;
        });
    }
}
