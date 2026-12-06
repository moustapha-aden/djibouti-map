<?php

namespace Tests\Feature\Administration;

use App\Models\User;
use Database\Seeders\AdminUserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminUserSeederTest extends TestCase
{
    use RefreshDatabase;

    private function environment(string $name): void
    {
        $this->app->detectEnvironment(fn (): string => $name);
    }

    public function test_locally_the_administrator_password_is_password(): void
    {
        $this->environment('local');

        $this->artisan('db:seed')->expectsOutputToContain('Mot de passe local : password')->assertSuccessful();

        $admin = User::query()->where('email', AdminUserSeeder::EMAIL)->sole();
        $this->assertSame('admin', $admin->role->value);
        $this->assertTrue(Hash::check('password', $admin->password));
        $this->assertDatabaseCount('users', 1); // no fictitious "Test User"
    }

    public function test_locally_seeding_again_resets_the_password_without_duplicate(): void
    {
        $this->environment('local');
        $user = User::factory()->viewer()->create(['email' => AdminUserSeeder::EMAIL, 'password' => 'autremdp2026']);

        $this->seed(AdminUserSeeder::class);
        $this->seed(AdminUserSeeder::class);

        $this->assertDatabaseCount('users', 1);
        $this->assertSame('admin', $user->refresh()->role->value);
        $this->assertTrue(Hash::check('password', $user->password));
    }

    public function test_outside_local_the_password_is_random_and_never_password(): void
    {
        $this->environment('production');

        $this->artisan('db:seed', ['--force' => true])->expectsOutputToContain('affiché une seule fois')->assertSuccessful();

        $admin = User::query()->where('email', AdminUserSeeder::EMAIL)->sole();
        $this->assertFalse(Hash::check('password', $admin->password));
    }

    public function test_outside_local_an_existing_password_is_kept(): void
    {
        $this->environment('production');
        $user = User::factory()->admin()->create(['email' => AdminUserSeeder::EMAIL, 'password' => 'monmotdepasse2026']);

        $this->artisan('db:seed', ['--class' => AdminUserSeeder::class, '--force' => true])->assertSuccessful();

        $this->assertTrue(Hash::check('monmotdepasse2026', $user->refresh()->password));
    }

    public function test_the_seeder_creates_no_fictitious_data(): void
    {
        $this->seed();

        $this->assertDatabaseCount('regions', 0);
        $this->assertDatabaseCount('facilities', 0);
        $this->assertDatabaseCount('streets', 0);
    }
}
