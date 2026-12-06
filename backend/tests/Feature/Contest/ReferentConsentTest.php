<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReferentConsentTest extends TestCase
{
    use RefreshDatabase;

    private ContestSchool $school;

    private User $referent;

    protected function setUp(): void
    {
        parent::setUp();
        $city = ContestCity::factory()->open()->create();
        $this->school = ContestSchool::factory()->create(['city_id' => $city->id]);
        $this->referent = User::factory()->role(UserRole::Referent)->create();
        $this->referent->forceFill(['school_id' => $this->school->id])->save();
    }

    public function test_a_referent_sees_the_pupils_of_their_school_pending_first_and_validates_a_consent(): void
    {
        $pending = ContestParticipant::factory()->minor()->create(['school_id' => $this->school->id, 'city_id' => $this->school->city_id]);
        ContestParticipant::factory()->create(['school_id' => $this->school->id, 'city_id' => $this->school->city_id]);
        ContestParticipant::factory()->minor()->create();

        $this->actingAs($this->referent, 'sanctum')
            ->getJson('/api/v1/contest/referent/participants')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $pending->id)
            ->assertJsonPath('data.0.guardian_consent_status', 'pending')
            ->assertJsonPath('data.0.guardian_phone', fn (string $phone) => str_contains($phone, '••'));

        $this->postJson("/api/v1/contest/participants/{$pending->id}/guardian-consent")
            ->assertOk()
            ->assertJsonPath('data.guardian_consent_status', 'approved')
            ->assertJsonPath('data.guardian_consent_method', 'Validée par le référent');

        $this->assertDatabaseHas('contest_participants', ['id' => $pending->id, 'guardian_consent_by' => $this->referent->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'guardian_consent_approved', 'user_id' => $this->referent->id]);
        $this->postJson("/api/v1/contest/participants/{$pending->id}/guardian-consent")->assertConflict();
    }

    public function test_a_referent_cannot_validate_a_pupil_of_another_school_but_an_administrator_can(): void
    {
        $other = ContestParticipant::factory()->minor()->create();

        $this->actingAs($this->referent, 'sanctum')->postJson("/api/v1/contest/participants/{$other->id}/guardian-consent")->assertForbidden();

        $this->actingAs(User::factory()->admin()->create(), 'sanctum');
        $this->getJson('/api/v1/contest/referent/participants?status=pending')->assertOk()->assertJsonCount(1, 'data');
        $this->postJson("/api/v1/contest/participants/{$other->id}/guardian-consent")
            ->assertOk()
            ->assertJsonPath('data.guardian_consent_method', 'Validée par l\'administration');
    }

    public function test_other_roles_have_no_access(): void
    {
        $pupil = ContestParticipant::factory()->minor()->create();
        $this->getJson('/api/v1/contest/referent/participants')->assertUnauthorized();

        foreach ([UserRole::Participant, UserRole::Moderator, UserRole::Juror, UserRole::Cartographer, UserRole::Pilot] as $role) {
            $this->actingAs(User::factory()->role($role)->create(), 'sanctum');
            $this->getJson('/api/v1/contest/referent/participants')->assertForbidden();
            $this->postJson("/api/v1/contest/participants/{$pupil->id}/guardian-consent")->assertForbidden();
        }
        $this->assertDatabaseHas('contest_participants', ['id' => $pupil->id, 'guardian_consent_status' => 'pending']);
    }

    public function test_an_administrator_attaches_a_referent_to_a_school(): void
    {
        $this->actingAs(User::factory()->admin()->create(), 'sanctum');

        $this->postJson('/api/v1/admin/users', [
            'name' => 'Référent test', 'email' => 'referent@example.test', 'role' => 'referent',
            'password' => 'Mot-de-passe-123!', 'password_confirmation' => 'Mot-de-passe-123!',
        ])->assertUnprocessable()->assertJsonValidationErrors('school_id');

        $this->postJson('/api/v1/admin/users', [
            'name' => 'Référent test', 'email' => 'referent@example.test', 'role' => 'referent', 'school_id' => $this->school->id,
            'password' => 'Mot-de-passe-123!', 'password_confirmation' => 'Mot-de-passe-123!',
        ])->assertCreated()->assertJsonPath('data.school.id', $this->school->id);
    }
}
