<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'motdepasse2026';

    public function test_a_user_updates_name_and_email_with_a_field_level_journal(): void
    {
        $user = User::factory()->create(['name' => 'Ancien', 'email' => 'ancien@example.dj']);

        $this->actingAs($user)->putJson('/api/v1/profile', ['name' => 'Nouveau', 'email' => 'Nouveau@Example.dj'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Nouveau')
            ->assertJsonPath('data.email', 'nouveau@example.dj');

        $entry = AuditLog::query()->where('action', 'profile_updated')->sole();
        $this->assertEquals(['old' => 'Ancien', 'new' => 'Nouveau'], $entry->changes['name']);
        $this->assertEquals(['old' => 'ancien@example.dj', 'new' => 'nouveau@example.dj'], $entry->changes['email']);
    }

    public function test_the_profile_cannot_change_role_or_activation(): void
    {
        $user = User::factory()->viewer()->create();

        $this->actingAs($user)->putJson('/api/v1/profile', ['role' => 'admin', 'is_active' => false])->assertOk();

        $this->assertSame('viewer', $user->refresh()->role->value);
        $this->assertTrue($user->is_active);
    }

    public function test_the_email_stays_unique(): void
    {
        User::factory()->create(['email' => 'pris@example.dj']);

        $this->actingAs(User::factory()->create())->putJson('/api/v1/profile', ['email' => 'pris@example.dj'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
    }

    public function test_the_password_change_requires_the_current_password(): void
    {
        $user = User::factory()->create(['password' => self::PASSWORD]);

        $this->actingAs($user)->putJson('/api/v1/profile/password', [
            'current_password' => 'pas-le-bon-2026', 'password' => 'nouveaumdp2027', 'password_confirmation' => 'nouveaumdp2027',
        ])->assertUnprocessable()->assertJsonPath('errors.current_password.0', 'Le mot de passe actuel est incorrect.');

        $this->actingAs($user)->putJson('/api/v1/profile/password', [
            'current_password' => self::PASSWORD, 'password' => 'nouveaumdp2027', 'password_confirmation' => 'nouveaumdp2027',
        ])->assertNoContent();

        $this->assertTrue(Hash::check('nouveaumdp2027', $user->refresh()->password));
        $entry = AuditLog::query()->where('action', 'password_changed')->sole();
        $this->assertNull($entry->changes, 'Le journal ne contient jamais de mot de passe.');
    }

    public function test_the_profile_requires_a_session(): void
    {
        $this->putJson('/api/v1/profile', ['name' => 'X'])->assertUnauthorized();
        $this->putJson('/api/v1/profile/password', [])->assertUnauthorized();
    }
}
