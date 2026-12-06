<?php

namespace Tests\Feature\Administration;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CreateAdminCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_creates_the_first_administrator_with_a_hidden_password(): void
    {
        $this->artisan('users:create-admin', ['email' => 'Admin@Example.DJ', '--name' => 'Administrateur'])
            ->expectsQuestion('Mot de passe (10 caractères minimum, lettres et chiffres)', 'motdepasse2026')
            ->expectsQuestion('Confirmer le mot de passe', 'motdepasse2026')
            ->expectsOutputToContain('Administrateur admin@example.dj créé.')
            ->assertSuccessful();

        $admin = User::query()->where('email', 'admin@example.dj')->sole();
        $this->assertSame('admin', $admin->role->value);
        $this->assertTrue(Hash::check('motdepasse2026', $admin->password));
        $this->assertDatabaseHas('audit_logs', ['action' => 'user_created', 'subject_id' => $admin->id]);
    }

    public function test_it_refuses_a_weak_or_mismatched_password(): void
    {
        $this->artisan('users:create-admin', ['email' => 'admin@example.dj', '--name' => 'A'])
            ->expectsQuestion('Mot de passe (10 caractères minimum, lettres et chiffres)', 'court')
            ->expectsQuestion('Confirmer le mot de passe', 'autre')
            ->assertFailed();

        $this->assertDatabaseCount('users', 0);
    }

    public function test_the_password_can_come_from_an_environment_variable(): void
    {
        putenv('DM_TEST_ADMIN_PASSWORD=motdepasse2026');
        try {
            $this->artisan('users:create-admin', ['email' => 'auto@example.dj', '--name' => 'Auto', '--password-env' => 'DM_TEST_ADMIN_PASSWORD'])->assertSuccessful();
            $this->artisan('users:create-admin', ['email' => 'vide@example.dj', '--name' => 'Vide', '--password-env' => 'DM_TEST_ABSENT'])->assertFailed();
        } finally {
            putenv('DM_TEST_ADMIN_PASSWORD');
        }

        $this->assertTrue(Hash::check('motdepasse2026', User::query()->where('email', 'auto@example.dj')->sole()->password));
        $this->assertDatabaseMissing('users', ['email' => 'vide@example.dj']);
    }

    public function test_it_promotes_an_existing_account_after_confirmation(): void
    {
        $user = User::factory()->viewer()->create(['email' => 'chef@example.dj']);

        $this->artisan('users:create-admin', ['email' => 'chef@example.dj'])
            ->expectsConfirmation('Donner le rôle Administrateur au compte existant chef@example.dj ?', 'yes')
            ->assertSuccessful();

        $this->assertSame('admin', $user->refresh()->role->value);
        $this->assertDatabaseHas('audit_logs', ['action' => 'role_changed', 'subject_id' => $user->id]);
    }
}
