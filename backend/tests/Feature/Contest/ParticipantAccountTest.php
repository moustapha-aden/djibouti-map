<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ParticipantAccountTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_participant_account_has_a_phone_and_neither_email_nor_password(): void
    {
        $participant = User::factory()->participant()->create(['name' => 'Hodan Ali']);

        $this->assertDatabaseHas('users', ['id' => $participant->id, 'email' => null, 'password' => null, 'role' => 'participant']);
        $this->assertSame("Hodan Ali <{$participant->phone}>", $participant->auditLabel());
    }

    public function test_every_account_has_an_email_or_a_phone(): void
    {
        $this->expectException(QueryException::class);
        $this->expectExceptionMessage('users_email_or_phone_check');

        DB::table('users')->insert(['name' => 'Personne', 'email' => null, 'phone' => null, 'password' => null]);
    }

    public function test_the_phone_is_stored_in_e164_format_and_unique(): void
    {
        try {
            // Savepoint: the refused insert must not abort the test transaction.
            DB::transaction(fn () => DB::table('users')->insert(['name' => 'Mauvais format', 'phone' => '77 12 34 56']));
            $this->fail('Un numéro hors format E.164 aurait dû être refusé.');
        } catch (QueryException $exception) {
            $this->assertStringContainsString('users_phone_format_check', $exception->getMessage());
        }

        DB::table('users')->insert(['name' => 'Premier', 'phone' => '+25377123456']);
        $this->expectException(QueryException::class);
        DB::table('users')->insert(['name' => 'Doublon', 'phone' => '+25377123456']);
    }

    public function test_an_administrator_creates_contest_staff_accounts_but_never_participants(): void
    {
        $this->actingAs(User::factory()->admin()->create());
        $account = ['name' => 'Juré Ahmed', 'password' => 'Provisoire-2027', 'password_confirmation' => 'Provisoire-2027'];

        $this->postJson('/api/v1/admin/users', [...$account, 'email' => 'jure@example.dj', 'role' => 'juror'])
            ->assertCreated()
            ->assertJsonPath('data.role', 'juror')
            ->assertJsonPath('data.permissions.contest_judge', true);

        $this->postJson('/api/v1/admin/users', [...$account, 'email' => 'participant@example.dj', 'role' => 'participant'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('role');

        $this->assertDatabaseMissing('users', ['email' => 'participant@example.dj']);
    }

    public function test_the_role_of_a_participant_cannot_be_changed_and_nobody_becomes_a_participant(): void
    {
        $this->actingAs(User::factory()->admin()->create());
        $participant = User::factory()->participant()->create();
        $moderator = User::factory()->role(UserRole::Moderator)->create();

        $this->patchJson("/api/v1/admin/users/{$participant->id}", ['role' => 'moderator'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('role');
        $this->patchJson("/api/v1/admin/users/{$moderator->id}", ['role' => 'participant'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('role');

        $this->assertSame(UserRole::Participant, $participant->refresh()->role);
        $this->assertSame(UserRole::Moderator, $moderator->refresh()->role);

        // Deactivating a participant stays possible.
        $this->patchJson("/api/v1/admin/users/{$participant->id}", ['is_active' => false])->assertOk();
        $this->assertFalse($participant->refresh()->is_active);
    }
}
