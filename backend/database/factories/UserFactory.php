<?php

namespace Database\Factories;

use App\Models\User;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
        ];
    }

    public function admin(): static
    {
        return $this->withRole(UserRole::Admin);
    }

    /** Draws and manages geographic data (the former "manager" role). */
    public function cartographer(): static
    {
        return $this->withRole(UserRole::Cartographer);
    }

    /** Read-only account (the former "viewer" role). */
    public function pilot(): static
    {
        return $this->withRole(UserRole::Pilot);
    }

    /** Staff or contest role given explicitly (role is not mass assignable). */
    public function role(UserRole $role): static
    {
        return $this->withRole($role);
    }

    /** Contest participant: phone number only, no e-mail address and no password (SMS login). */
    public function participant(): static
    {
        return $this->state(fn (array $attributes) => [
            'email' => null,
            'email_verified_at' => null,
            'password' => null,
            'remember_token' => null,
        ])->afterMaking(function (User $user): void {
            $user->phone ??= '+2537'.fake()->unique()->numerify('#######');
            $user->role = UserRole::Participant;
        });
    }

    public function inactive(): static
    {
        return $this->afterMaking(fn (User $user) => $user->is_active = false);
    }

    /** Account created by an administrator, not yet logged in with its own password. */
    public function mustChangePassword(): static
    {
        return $this->afterMaking(fn (User $user) => $user->must_change_password = true);
    }

    /** `role` is not mass assignable: set after making. */
    private function withRole(UserRole $role): static
    {
        return $this->afterMaking(fn (User $user) => $user->role = $role);
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }
}
