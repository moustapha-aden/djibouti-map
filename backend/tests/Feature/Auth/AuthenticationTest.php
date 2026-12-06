<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Sanctum SPA authentication (session cookie). Requests carry the frontend origin,
 * as the browser does, so that Sanctum treats them as stateful.
 */
class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    private const FRONTEND = ['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/'];

    private const PASSWORD = 'motdepasse2026';

    public function test_a_visitor_gets_a_null_user_without_error(): void
    {
        $this->getJson('/api/v1/auth/user')->assertOk()->assertExactJson(['data' => null]);
    }

    public function test_there_is_no_public_registration(): void
    {
        $this->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/register', [
            'name' => 'Amina', 'email' => 'amina@example.dj', 'password' => self::PASSWORD, 'password_confirmation' => self::PASSWORD,
        ])->assertNotFound();

        $this->assertDatabaseCount('users', 0);
        $this->assertGuest();
    }

    public function test_login_opens_a_session_and_is_journaled(): void
    {
        $user = User::factory()->cartographer()->create(['password' => self::PASSWORD]);

        $this->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/login', ['email' => strtoupper($user->email), 'password' => self::PASSWORD])
            ->assertOk()
            ->assertJsonPath('data.role', 'cartographer')
            ->assertJsonPath('data.permissions', [
                'manage_geography' => true, 'certify_data' => false, 'collect_addresses' => true,
                'validate_addresses' => true, 'manage_users' => false, 'view_audit_logs' => false,
                'contest_participate' => false, 'contest_refer' => false, 'contest_moderate' => false,
                'contest_judge' => false, 'contest_map' => true, 'contest_monitor' => false, 'contest_administer' => false,
            ]);

        $this->assertAuthenticatedAs($user);
        $this->assertNotNull($user->refresh()->last_login_at);
        $this->assertDatabaseHas('audit_logs', ['action' => 'login', 'user_id' => $user->id]);
    }

    public function test_wrong_credentials_get_one_generic_message_and_are_journaled(): void
    {
        $user = User::factory()->create(['password' => self::PASSWORD]);

        foreach ([[$user->email, 'mauvais-mot-2026'], ['inconnu@example.dj', self::PASSWORD]] as [$email, $password]) {
            $this->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $password])
                ->assertUnprocessable()
                ->assertJsonPath('errors.email.0', 'Adresse e-mail ou mot de passe incorrect.');
        }

        $this->assertGuest();
        $this->assertSame(2, AuditLog::query()->where('action', 'login_failed')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'login_failed', 'subject_id' => $user->id, 'user_id' => null]);
    }

    public function test_a_deactivated_account_cannot_log_in(): void
    {
        $user = User::factory()->inactive()->create(['password' => self::PASSWORD]);

        $this->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => self::PASSWORD])
            ->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Ce compte est désactivé. Contactez un administrateur.');

        $this->assertGuest('web');
        $this->assertDatabaseHas('audit_logs', ['action' => 'login_refused', 'subject_id' => $user->id]);
    }

    public function test_login_is_refused_outside_the_web_application(): void
    {
        $user = User::factory()->create(['password' => self::PASSWORD]);

        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => self::PASSWORD])->assertStatus(400);
        $this->assertGuest();
    }

    public function test_repeated_attempts_are_rate_limited(): void
    {
        $user = User::factory()->create(['password' => self::PASSWORD]);

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $this->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'faux-mot-2026'])->assertUnprocessable();
        }

        $this->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => self::PASSWORD])->assertTooManyRequests();
    }

    public function test_logout_ends_the_session(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->withHeaders(self::FRONTEND)->postJson('/api/v1/auth/logout')->assertNoContent();

        $this->assertGuest('web');
        $this->assertDatabaseHas('audit_logs', ['action' => 'logout', 'user_id' => $user->id]);
    }

    public function test_logout_requires_a_session(): void
    {
        $this->postJson('/api/v1/auth/logout')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Connectez-vous pour effectuer cette action.');
    }

    public function test_the_current_user_exposes_permissions_but_never_secrets(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->getJson('/api/v1/auth/user')
            ->assertOk()
            ->assertJsonPath('data.role_label', 'Administrateur')
            ->assertJsonPath('data.permissions.certify_data', true)
            ->assertJsonMissingPath('data.password')
            ->assertJsonMissingPath('data.remember_token');
    }

    public function test_a_session_of_a_deactivated_account_is_closed(): void
    {
        $user = User::factory()->inactive()->create();

        $this->actingAs($user)->getJson('/api/v1/auth/user')->assertOk()->assertExactJson(['data' => null]);
    }
}
