<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestOtpChallenge;
use App\Modules\ContestCore\Services\Sms\DisabledSmsSender;
use App\Modules\ContestCore\Services\Sms\SmsSender;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ParticipantLoginTest extends TestCase
{
    use RefreshDatabase;

    /** The contest web app: Sanctum opens a session only for requests coming from it. */
    private const FRONTEND = ['Origin' => 'http://localhost:3000', 'Referer' => 'http://localhost:3000/'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(self::FRONTEND);
    }

    private function requestCode(string $phone = '77 12 34 56'): string
    {
        return (string) $this->postJson('/api/v1/contest/auth/otp', ['phone' => $phone])
            ->assertOk()
            ->assertJsonPath('simulated_sms.to', '+253 77 •• •• '.substr(preg_replace('/\D/', '', $phone), -2))
            ->json('simulated_sms.code');
    }

    public function test_an_unknown_number_gets_a_participant_account_after_the_sms_code(): void
    {
        $code = $this->requestCode();

        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);
        $this->assertNotSame($code, ContestOtpChallenge::query()->value('code_hash'), 'The code is never stored in clear.');

        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '+25377123456', 'code' => $code])
            ->assertOk()
            ->assertJsonPath('data.new_account', true)
            ->assertJsonPath('data.registered', false)
            ->assertJsonPath('data.user.role', 'participant')
            ->assertJsonPath('data.user.email', null)
            ->assertJsonPath('data.user.permissions.contest_participate', true);

        $this->assertAuthenticated();
        $this->assertDatabaseHas('users', ['phone' => '+25377123456', 'role' => 'participant', 'email' => null]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'login', 'subject_type' => 'user']);

        // Single use.
        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '+25377123456', 'code' => $code])->assertUnprocessable()->assertJsonValidationErrors('code');
    }

    public function test_a_known_participant_logs_in_again_with_a_new_code(): void
    {
        $user = User::factory()->participant()->create(['phone' => '+25377123456']);

        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '77123456', 'code' => $this->requestCode()])
            ->assertOk()
            ->assertJsonPath('data.new_account', false)
            ->assertJsonPath('data.user.id', $user->id);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_a_wrong_code_counts_attempts_and_an_old_code_stops_working(): void
    {
        $first = $this->requestCode();
        $second = $this->requestCode();

        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '77123456', 'code' => $first === '000000' ? '111111' : '000000'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => 'Il vous reste 4 essai(s)']);
        if ($first !== $second) {
            $this->postJson('/api/v1/contest/auth/verify', ['phone' => '77123456', 'code' => $first])->assertUnprocessable();
        }
        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '77123456', 'code' => $second])->assertOk();
    }

    public function test_an_expired_code_is_refused(): void
    {
        $code = $this->requestCode();
        $this->travel(6)->minutes();

        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '77123456', 'code' => $code])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => 'expiré']);
        $this->assertGuest();
    }

    public function test_invalid_numbers_and_staff_numbers_are_refused(): void
    {
        $this->postJson('/api/v1/contest/auth/otp', ['phone' => '21 35 00 00'])->assertUnprocessable()->assertJsonValidationErrors('phone');
        $this->postJson('/api/v1/contest/auth/otp', ['phone' => '+33612345678'])->assertUnprocessable()->assertJsonValidationErrors('phone');

        User::factory()->role(UserRole::Referent)->create(['phone' => '+25377999999']);
        $this->postJson('/api/v1/contest/auth/verify', ['phone' => '77999999', 'code' => $this->requestCode('77999999')])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['phone' => 'adresse e-mail']);
        $this->assertGuest();
    }

    public function test_sms_codes_are_rate_limited_per_number(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $this->requestCode();
        }
        $this->postJson('/api/v1/contest/auth/otp', ['phone' => '77123456'])->assertTooManyRequests();
    }

    public function test_the_code_is_not_returned_with_a_real_sms_driver(): void
    {
        $this->app->instance(SmsSender::class, new DisabledSmsSender);

        // The disabled driver refuses to send: nothing is created.
        $this->postJson('/api/v1/contest/auth/otp', ['phone' => '77123456'])->assertServiceUnavailable()->assertJsonMissingPath('simulated_sms');
        $this->assertDatabaseCount('contest_otp_challenges', 0);
    }
}
