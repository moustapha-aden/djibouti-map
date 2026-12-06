<?php

namespace Tests\Feature\Administration;

use App\Models\User;
use App\Modules\Users\Support\PasswordGenerator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ResetPasswordCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_generates_a_new_password_that_works_and_is_journaled(): void
    {
        $user = User::factory()->admin()->create(['email' => 'admin@example.dj', 'password' => 'ancienmdp2026']);

        $this->assertSame(0, Artisan::call('users:reset-password', ['email' => ' Admin@Example.dj ']));
        preg_match('/^\s+([A-Za-z2-9]{4}(?:-[A-Za-z2-9]{4}){3})\s*$/m', Artisan::output(), $match);

        $this->assertNotEmpty($match, 'Le mot de passe est affiché.');
        $this->assertTrue(Hash::check($match[1], $user->refresh()->password));
        $this->assertFalse(Hash::check('ancienmdp2026', $user->password));
        $this->assertDatabaseHas('audit_logs', ['action' => 'password_reset', 'subject_id' => $user->id]);
    }

    public function test_an_unknown_account_is_reported(): void
    {
        $this->artisan('users:reset-password', ['email' => 'inconnu@example.dj'])->assertFailed();
    }

    public function test_generated_passwords_avoid_ambiguous_characters_and_satisfy_the_policy(): void
    {
        foreach (range(1, 200) as $ignored) {
            $password = PasswordGenerator::generate();
            $this->assertMatchesRegularExpression('/^[a-km-zA-HJ-NP-Z2-9]{4}(-[a-km-zA-HJ-NP-Z2-9]{4}){3}$/', $password);
            $this->assertMatchesRegularExpression('/[A-Za-z]/', $password);
            $this->assertMatchesRegularExpression('/[0-9]/', $password);
        }
    }
}
