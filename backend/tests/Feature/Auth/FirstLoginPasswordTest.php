<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FirstLoginPasswordTest extends TestCase
{
    use RefreshDatabase;

    private const TEMPORARY = 'provisoire2026';

    private const OWN = 'personnel2027';

    public function test_an_account_created_by_an_administrator_must_change_its_password(): void
    {
        $this->actingAs(User::factory()->admin()->create())->postJson('/api/v1/admin/users', [
            'name' => 'Agent Ali', 'email' => 'ali@example.dj', 'role' => 'agent',
            'password' => self::TEMPORARY, 'password_confirmation' => self::TEMPORARY,
        ])->assertCreated()->assertJsonPath('data.must_change_password', true);

        $this->assertTrue(User::query()->where('email', 'ali@example.dj')->sole()->must_change_password);
    }

    public function test_changes_are_refused_until_the_password_is_changed_but_reading_stays_allowed(): void
    {
        $user = User::factory()->admin()->mustChangePassword()->create(['password' => self::TEMPORARY]);

        $this->actingAs($user)->getJson('/api/v1/auth/user')->assertOk()->assertJsonPath('data.must_change_password', true);
        $this->actingAs($user)->putJson('/api/v1/profile', ['name' => 'Autre nom'])
            ->assertForbidden()
            ->assertJsonPath('code', 'password_change_required');
        $this->actingAs($user)->postJson('/api/v1/regions', ['name' => 'Test', 'code' => 'DJ-TEST'])
            ->assertForbidden()
            ->assertJsonPath('code', 'password_change_required');
        $this->getJson('/api/v1/regions')->assertOk();
    }

    public function test_choosing_a_new_password_ends_the_first_login_step(): void
    {
        $user = User::factory()->mustChangePassword()->create(['password' => self::TEMPORARY]);

        $this->actingAs($user)->putJson('/api/v1/profile/password', [
            'current_password' => self::TEMPORARY, 'password' => self::OWN, 'password_confirmation' => self::OWN,
        ])->assertNoContent();

        $this->assertFalse($user->refresh()->must_change_password);
        $this->actingAs($user)->putJson('/api/v1/profile', ['name' => 'Nouveau nom'])->assertOk();
    }

    public function test_existing_accounts_are_not_affected(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->getJson('/api/v1/auth/user')->assertJsonPath('data.must_change_password', false);
        $this->actingAs($user)->putJson('/api/v1/profile', ['name' => 'Nouveau nom'])->assertOk();
    }
}
