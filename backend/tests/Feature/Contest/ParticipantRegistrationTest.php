<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ParticipantRegistrationTest extends TestCase
{
    use RefreshDatabase;

    private ContestCity $city;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->city = ContestCity::factory()->open()->create(['display_name' => 'Ville test']);
        $this->user = User::factory()->participant()->create(['phone' => '+25377123456']);
    }

    /**
     * @return array<string, mixed>
     */
    private function form(array $overrides = []): array
    {
        return [
            'first_name' => 'Amina',
            'last_name' => 'Test',
            'birth_date' => now()->subYears(20)->toDateString(),
            'city_id' => $this->city->id,
            'school_id' => null,
            'rules_accepted' => true,
            ...$overrides,
        ];
    }

    public function test_an_adult_registers_and_gets_a_pseudonym(): void
    {
        $this->actingAs($this->user)
            ->postJson('/api/v1/contest/registration', $this->form())
            ->assertCreated()
            ->assertJsonPath('data.registered', true)
            ->assertJsonPath('data.participant.minor', false)
            ->assertJsonPath('data.participant.guardian_consent_status', 'not_required')
            ->assertJsonPath('data.participant.can_participate', true)
            ->assertJsonPath('data.participant.city.name', 'Ville test')
            ->assertJsonPath('simulated_sms', null);

        $participant = ContestParticipant::query()->sole();
        $this->assertMatchesRegularExpression('/^P-[A-Z2-9]{6}$/', $participant->pseudonym);
        $this->assertSame('provisoire', $participant->rules_version);
        $this->assertSame('Amina Test', $this->user->refresh()->name);
        $entry = $this->user->refresh();
        $this->assertDatabaseHas('audit_logs', ['action' => 'registered', 'subject_label' => $participant->pseudonym]);
        $this->assertNotNull($entry);

        $this->postJson('/api/v1/contest/registration', $this->form())->assertConflict();
    }

    public function test_a_minor_needs_a_parent_number_and_the_parent_gets_a_code(): void
    {
        $this->actingAs($this->user);
        $minor = $this->form(['birth_date' => now()->subYears(15)->toDateString()]);

        $this->postJson('/api/v1/contest/registration', $minor)->assertUnprocessable()->assertJsonValidationErrors('guardian_phone');
        $this->postJson('/api/v1/contest/registration', [...$minor, 'guardian_phone' => '77 12 34 56'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['guardian_phone' => 'différent']);

        $code = $this->postJson('/api/v1/contest/registration', [...$minor, 'guardian_phone' => '77 65 43 21'])
            ->assertCreated()
            ->assertJsonPath('data.participant.minor', true)
            ->assertJsonPath('data.participant.guardian_consent_status', 'pending')
            ->assertJsonPath('data.participant.can_participate', false)
            ->assertJsonPath('data.participant.guardian_phone', '+253 77 •• •• 21')
            ->assertJsonPath('simulated_sms.to', '+253 77 •• •• 21')
            ->json('simulated_sms.code');

        $this->postJson('/api/v1/contest/guardian-consent/verify', ['code' => $code])
            ->assertOk()
            ->assertJsonPath('data.participant.guardian_consent_status', 'approved')
            ->assertJsonPath('data.participant.can_participate', true);
        $this->assertDatabaseHas('contest_participants', ['guardian_consent_method' => 'sms', 'guardian_consent_by' => null]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'guardian_consent_approved']);
    }

    public function test_registration_is_limited_to_open_cities_and_their_schools(): void
    {
        $closed = ContestCity::factory()->create();
        $otherSchool = ContestSchool::factory()->create(['city_id' => $closed->id]);
        $this->actingAs($this->user);

        $this->postJson('/api/v1/contest/registration', $this->form(['city_id' => $closed->id]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['city_id' => 'pas ouvertes']);
        $this->postJson('/api/v1/contest/registration', $this->form(['school_id' => $otherSchool->id]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('school_id');
        $this->postJson('/api/v1/contest/registration', $this->form(['rules_accepted' => false]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('rules_accepted');

        $this->assertDatabaseCount('contest_participants', 0);
    }

    public function test_only_participant_accounts_register(): void
    {
        $this->postJson('/api/v1/contest/registration', $this->form())->assertUnauthorized();
        $this->getJson('/api/v1/contest/me')->assertUnauthorized();

        foreach ([UserRole::Admin, UserRole::Referent, UserRole::Cartographer] as $role) {
            $this->actingAs(User::factory()->role($role)->create(), 'sanctum')
                ->postJson('/api/v1/contest/registration', $this->form())
                ->assertForbidden();
        }
    }

    public function test_the_profile_of_a_participant_who_has_not_registered_yet(): void
    {
        $this->actingAs($this->user)
            ->getJson('/api/v1/contest/me')
            ->assertOk()
            ->assertJsonPath('data.registered', false)
            ->assertJsonPath('data.participant', null)
            ->assertJsonPath('data.phone', '+25377123456');

        $this->postJson('/api/v1/contest/teams', ['name' => 'Équipe'])->assertConflict();
    }
}
