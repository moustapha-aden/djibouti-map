<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestCore\Models\ContestSetting;
use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Lot 6: ranking, photo library (withdraw / reinstate, CSV) and participants / teams
 * administration. Synthetic square commune (43.14, 11.58) → (43.145, 11.585).
 */
class ContestAdministrationTest extends TestCase
{
    use RefreshDatabase;

    private ContestCity $city;

    private ContestCommune $commune;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->city = ContestCity::factory()->open()->create();
        $this->commune = ContestCommune::factory()->open()->square(43.14, 11.58)->create(['city_id' => $this->city->id, 'capacity' => 10]);
    }

    private function admin(): User
    {
        return User::factory()->role(UserRole::Admin)->create();
    }

    private function participant(string $firstName = 'Hodan'): ContestParticipant
    {
        return ContestParticipant::factory()->create(['city_id' => $this->city->id, 'first_name' => $firstName, 'last_name' => 'Testname']);
    }

    private function photo(ContestParticipant $participant, string $status = 'validated', bool $reserve = true): int
    {
        if ($reserve) {
            $this->actingAs($participant->user, 'sanctum')->putJson('/api/v1/contest/reservation', ['commune_id' => $this->commune->id])->assertOk();
        }
        $id = $this->actingAs($participant->user, 'sanctum')->post('/api/v1/contest/submissions', [
            'client_uuid' => (string) Str::uuid(),
            'category' => 'monuments',
            'title' => 'La porte du vieux marché',
            'story' => 'Mon grand-père vendait ici le matin, avant que le marché ne soit rebâti.',
            'people_declaration' => 'none',
            'photo' => UploadedFile::fake()->image('photo.jpg', 800, 600),
            'longitude' => 43.141,
            'latitude' => 11.581,
            'captured_at' => now()->subMinutes(10)->toIso8601String(),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
        Submission::query()->whereKey($id)->update(['status' => $status]);

        return $id;
    }

    private function score(int $submissionId, int $photo, int $heritage, int $story): void
    {
        ContestSetting::query()->updateOrCreate(['key' => ContestSettingKey::JudgingOpen], ['value' => true]);
        $juror = User::factory()->role(UserRole::Juror)->create();
        $this->actingAs($juror, 'sanctum')
            ->putJson("/api/v1/contest/judging/photos/{$submissionId}/score", ['photo_quality' => $photo, 'heritage_interest' => $heritage, 'story_quality' => $story])
            ->assertOk();
    }

    public function test_admin_routes_require_a_session_and_the_administer_permission(): void
    {
        $urls = ['/api/v1/contest/judging/ranking', '/api/v1/contest/admin/submissions', '/api/v1/contest/admin/participants', '/api/v1/contest/admin/teams'];
        foreach ($urls as $url) {
            $this->getJson($url)->assertUnauthorized();
        }
        foreach ([UserRole::Moderator, UserRole::Juror, UserRole::Cartographer, UserRole::Pilot] as $role) {
            $user = User::factory()->role($role)->create();
            foreach ($urls as $url) {
                $this->actingAs($user, 'sanctum')->getJson($url)->assertForbidden();
            }
        }
        $author = $this->participant();
        $id = $this->photo($author);
        $this->actingAs($author->user, 'sanctum')->postJson("/api/v1/contest/admin/submissions/{$id}/withdraw", ['reason' => 'Test'])->assertForbidden();
    }

    public function test_ranking_orders_groups_by_best_photo_then_second(): void
    {
        $first = $this->participant('Amina');
        $second = $this->participant('Bilal');
        $unscored = $this->participant('Chehem');
        $a1 = $this->photo($first);
        $a2 = $this->photo($first, reserve: false);
        $b1 = $this->photo($second);
        $this->photo($unscored);
        $this->score($a1, 8, 8, 8);
        $this->score($a2, 5, 5, 5);
        $this->score($b1, 9, 9, 9);

        $response = $this->actingAs($this->admin(), 'sanctum')->getJson('/api/v1/contest/judging/ranking')->assertOk();
        $groups = $response->json('data');
        $this->assertSame([$second->pseudonym, $first->pseudonym, $unscored->pseudonym], array_column($groups, 'pseudonym'));
        $this->assertSame([1, 2, null], array_column($groups, 'rank'));
        $this->assertEquals(24, $groups[1]['best']);
        $this->assertEquals(15, $groups[1]['second']);
        $this->assertSame(4, $response->json('meta.photos'));

        $csv = $this->actingAs($this->admin(), 'sanctum')->get('/api/v1/contest/judging/ranking/export');
        $csv->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
        $this->assertStringContainsString($second->pseudonym, $csv->streamedContent());
    }

    public function test_library_shows_the_author_and_counts_per_status(): void
    {
        $participant = $this->participant();
        $id = $this->photo($participant);
        $this->photo($participant, 'submitted', reserve: false);

        $this->actingAs($this->admin(), 'sanctum')->getJson('/api/v1/contest/admin/submissions?status=validated')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.author.name', 'Hodan Testname')
            ->assertJsonPath('data.0.author.pseudonym', $participant->pseudonym)
            ->assertJsonPath('data.0.commune', $this->commune->journalLabel())
            ->assertJsonPath('meta.counts.validated', 1)
            ->assertJsonPath('meta.counts.submitted', 1);

        $this->actingAs($this->admin(), 'sanctum')->getJson('/api/v1/contest/admin/submissions?q=Testname')->assertJsonCount(2, 'data');
        $this->actingAs($this->admin(), 'sanctum')->getJson('/api/v1/contest/admin/submissions?q=introuvable')->assertJsonCount(0, 'data');

        $csv = $this->actingAs($this->admin(), 'sanctum')->get('/api/v1/contest/admin/submissions/export');
        $csv->assertOk();
        $this->assertStringContainsString('Hodan Testname', $csv->streamedContent());
    }

    public function test_withdraw_and_reinstate_a_photo_are_journaled(): void
    {
        $id = $this->photo($this->participant());
        $admin = $this->admin();

        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/submissions/{$id}/withdraw", ['reason' => ''])->assertJsonValidationErrors('reason');
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/submissions/{$id}/withdraw", ['reason' => 'Photo publiée ailleurs'])
            ->assertOk()
            ->assertJsonPath('data.status', 'withdrawn')
            ->assertJsonPath('data.withdrawn_reason', 'Photo publiée ailleurs');
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/submissions/{$id}/withdraw", ['reason' => 'Encore'])->assertStatus(409);
        $this->assertDatabaseHas('audit_logs', ['action' => 'withdrawn', 'subject_type' => 'contest_submission', 'subject_id' => $id, 'user_id' => $admin->id]);

        // No moderation decision on this revision: the photo goes back to moderation.
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/submissions/{$id}/reinstate")
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted');
        $this->assertDatabaseHas('audit_logs', ['action' => 'reinstated', 'subject_id' => $id]);
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/submissions/{$id}/reinstate")->assertStatus(409);
    }

    public function test_admin_suspends_and_deletes_participants(): void
    {
        $admin = $this->admin();
        $withPhoto = $this->participant('Amina');
        $this->photo($withPhoto);
        $without = $this->participant('Bilal');

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/contest/admin/participants?q=Amina')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.submissions_count', 1);

        $this->actingAs($admin, 'sanctum')->patchJson("/api/v1/contest/admin/participants/{$without->id}", ['is_active' => false])
            ->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertFalse($without->user->fresh()->is_active);
        $this->assertDatabaseHas('audit_logs', ['action' => 'participant_deactivated', 'subject_id' => $without->id]);

        $this->actingAs($admin, 'sanctum')->deleteJson("/api/v1/contest/admin/participants/{$withPhoto->id}")->assertStatus(409);
        $this->actingAs($admin, 'sanctum')->deleteJson("/api/v1/contest/admin/participants/{$without->id}")->assertNoContent();
        $this->assertDatabaseMissing('contest_participants', ['id' => $without->id]);
        $this->assertDatabaseMissing('users', ['id' => $without->user_id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'deleted', 'subject_type' => 'contest_participant', 'subject_id' => $without->id]);
    }

    public function test_admin_removes_members_and_dissolves_teams(): void
    {
        $admin = $this->admin();
        $creator = $this->participant('Amina');
        $member = $this->participant('Bilal');
        $this->actingAs($creator->user, 'sanctum')->postJson('/api/v1/contest/teams', ['name' => 'Les curieux'])->assertSuccessful();
        $team = ContestTeam::query()->sole();
        $this->actingAs($member->user, 'sanctum')->postJson('/api/v1/contest/teams/join', ['invite_code' => $team->invite_code])->assertSuccessful();
        $this->actingAs($creator->user, 'sanctum')->putJson('/api/v1/contest/reservation', ['commune_id' => $this->commune->id])->assertOk();

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/contest/admin/teams')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonCount(2, 'data.0.members');

        $this->actingAs($admin, 'sanctum')->deleteJson("/api/v1/contest/admin/teams/{$team->id}/members/{$member->id}")
            ->assertOk()->assertJsonCount(1, 'data.members')->assertJsonPath('data.dissolved_at', null);
        $this->assertDatabaseHas('audit_logs', ['action' => 'team_member_removed', 'subject_id' => $team->id]);

        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/teams/{$team->id}/dissolve")->assertOk()->assertJsonCount(0, 'data.members');
        $this->assertNotNull($team->fresh()->dissolved_at);
        $this->assertSame(0, ContestReservation::query()->where('team_id', $team->id)->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'team_dissolved', 'subject_id' => $team->id]);
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/contest/admin/teams/{$team->id}/dissolve")->assertStatus(409);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/contest/admin/teams')->assertJsonCount(0, 'data');
    }
}
