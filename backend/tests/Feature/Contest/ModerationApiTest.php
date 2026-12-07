<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Synthetic square commune (43.14, 11.58) → (43.145, 11.585); photos sent through the API.
 */
class ModerationApiTest extends TestCase
{
    use RefreshDatabase;

    private ContestCity $city;

    private ContestCommune $commune;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->city = ContestCity::factory()->open()->create();
        $this->commune = ContestCommune::factory()->open()->square(43.14, 11.58)->create(['city_id' => $this->city->id, 'capacity' => 5]);
    }

    private function participant(): ContestParticipant
    {
        $participant = ContestParticipant::factory()->create(['city_id' => $this->city->id, 'first_name' => 'Hodan', 'last_name' => 'Secretname']);
        $this->actingAs($participant->user, 'sanctum')->putJson('/api/v1/contest/reservation', ['commune_id' => $this->commune->id])->assertOk();

        return $participant;
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function send(ContestParticipant $participant, array $overrides = []): int
    {
        return $this->actingAs($participant->user, 'sanctum')->post('/api/v1/contest/submissions', [
            'client_uuid' => (string) Str::uuid(),
            'category' => 'monuments',
            'title' => 'La porte du vieux marché',
            'story' => 'Mon grand-père vendait ici le matin, avant que le marché ne soit rebâti.',
            'people_declaration' => 'none',
            'photo' => UploadedFile::fake()->image('photo.jpg', 800, 600),
            'longitude' => 43.141,
            'latitude' => 11.581,
            'accuracy_m' => 8,
            'captured_at' => now()->subMinutes(10)->toIso8601String(),
            ...$overrides,
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
    }

    private function moderator(): User
    {
        return User::factory()->role(UserRole::Moderator)->create();
    }

    public function test_the_queue_and_the_detail_never_reveal_the_author(): void
    {
        $participant = $this->participant();
        $id = $this->send($participant);
        $this->actingAs($this->moderator(), 'sanctum');

        $list = $this->getJson('/api/v1/contest/moderation/submissions')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.author.pseudonym', $participant->pseudonym)
            ->assertJsonPath('data.0.author.minor', false)
            ->assertJsonPath('meta.counts.submitted', 1);

        $detail = $this->getJson("/api/v1/contest/moderation/submissions/{$id}")
            ->assertOk()
            ->assertJsonPath('data.checks.distance_to_commune_m', 0)
            ->assertJsonPath('data.checks.accuracy_good', true)
            ->assertJsonPath('data.checks.in_excluded_zone', false)
            ->assertJsonPath('data.geometry.point.type', 'Point')
            ->assertJsonPath('data.geometry.commune.type', 'MultiPolygon');

        foreach ([$list->getContent(), $detail->getContent()] as $json) {
            $this->assertStringNotContainsString('Secretname', $json);
            $this->assertStringNotContainsString('Hodan', $json);
            $this->assertStringNotContainsString((string) $participant->user->phone, $json);
            $this->assertStringNotContainsString('birth_date', $json);
            $this->assertStringNotContainsString('team', $json);
        }
        $this->get("/api/v1/contest/moderation/submissions/{$id}/photo?size=thumb")->assertOk();
    }

    public function test_a_possible_duplicate_is_flagged(): void
    {
        $id = $this->send($this->participant());
        $this->send($this->participant(), ['longitude' => 43.1411, 'latitude' => 11.5811]);
        $this->send($this->participant(), ['longitude' => 43.1440, 'latitude' => 11.5840]);

        $this->actingAs($this->moderator(), 'sanctum')
            ->getJson("/api/v1/contest/moderation/submissions/{$id}")
            ->assertJsonCount(1, 'data.checks.duplicates');
    }

    public function test_a_validation_is_final_and_journaled(): void
    {
        $id = $this->send($this->participant());
        $this->actingAs($this->moderator(), 'sanctum');

        $this->postJson("/api/v1/contest/moderation/submissions/{$id}/decision", ['revision' => 1, 'decision' => 'validated'])
            ->assertOk()
            ->assertJsonPath('data.status', 'validated');
        $this->postJson("/api/v1/contest/moderation/submissions/{$id}/decision", ['revision' => 1, 'decision' => 'rejected', 'reason_code' => 'not_heritage'])
            ->assertConflict();

        $this->assertDatabaseCount('contest_moderation_decisions', 1);
        $this->assertDatabaseHas('audit_logs', ['action' => 'moderated', 'subject_type' => 'contest_submission', 'subject_id' => $id]);
    }

    public function test_reasons_are_checked_against_the_decision(): void
    {
        $id = $this->send($this->participant());
        $this->actingAs($this->moderator(), 'sanctum');
        $url = "/api/v1/contest/moderation/submissions/{$id}/decision";

        $this->postJson($url, ['revision' => 1, 'decision' => 'rejected'])->assertUnprocessable()->assertJsonValidationErrors('reason_code');
        $this->postJson($url, ['revision' => 1, 'decision' => 'rejected', 'reason_code' => 'photo_blurry'])->assertUnprocessable()->assertJsonValidationErrors('reason_code');
        $this->postJson($url, ['revision' => 1, 'decision' => 'rejected', 'reason_code' => 'other'])->assertUnprocessable()->assertJsonValidationErrors('message');
        $this->postJson($url, ['revision' => 1, 'decision' => 'validated', 'reason_code' => 'other'])->assertUnprocessable()->assertJsonValidationErrors('reason_code');
        $this->getJson('/api/v1/contest/moderation/reasons')->assertOk()->assertJsonPath('data.correction_requested.0.code', 'story_insufficient');
    }

    public function test_a_correction_round_trip_shows_the_reason_to_the_author(): void
    {
        $participant = $this->participant();
        $id = $this->send($participant);
        $moderator = $this->moderator();

        $this->actingAs($moderator, 'sanctum')->postJson("/api/v1/contest/moderation/submissions/{$id}/decision", [
            'revision' => 1,
            'decision' => 'correction_requested',
            'reason_code' => 'photo_blurry',
            'message' => 'La porte est coupée à gauche.',
        ])->assertOk()->assertJsonPath('data.status', 'correction_requested');

        $this->actingAs($participant->user, 'sanctum')->getJson('/api/v1/contest/submissions')
            ->assertJsonPath('data.0.moderation.reason', 'Photo floue, sombre ou de travers')
            ->assertJsonPath('data.0.moderation.message', 'La porte est coupée à gauche.')
            ->assertJsonPath('data.0.moderation.needs_new_photo', true);

        $this->post("/api/v1/contest/submissions/{$id}/correction", [
            'photo' => UploadedFile::fake()->image('photo.jpg', 800, 600),
            'longitude' => 43.142,
            'latitude' => 11.582,
            'captured_at' => now()->toIso8601String(),
        ], ['Accept' => 'application/json'])->assertOk()->assertJsonPath('data.revision', 2);

        // A decision on the old shot is refused; the new one can be decided.
        $this->actingAs($moderator, 'sanctum');
        $this->postJson("/api/v1/contest/moderation/submissions/{$id}/decision", ['revision' => 1, 'decision' => 'validated'])->assertConflict();
        $this->postJson("/api/v1/contest/moderation/submissions/{$id}/decision", ['revision' => 2, 'decision' => 'validated'])->assertOk();
        $this->getJson("/api/v1/contest/moderation/submissions/{$id}")->assertJsonCount(2, 'data.history');
    }

    public function test_refused_photos_are_not_in_moderation(): void
    {
        $id = $this->send($this->participant(), ['longitude' => 43.2]);
        $this->assertSame(SubmissionStatus::Refused, Submission::query()->findOrFail($id)->status);

        $this->actingAs($this->moderator(), 'sanctum');
        $this->getJson('/api/v1/contest/moderation/submissions?status=')->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/contest/moderation/submissions/{$id}")->assertNotFound();
    }

    public function test_only_moderators_and_administrators_moderate(): void
    {
        $id = $this->send($this->participant());

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/contest/moderation/submissions')->assertUnauthorized();
        foreach ([UserRole::Pilot, UserRole::Juror, UserRole::Cartographer, UserRole::Referent] as $role) {
            $this->actingAs(User::factory()->role($role)->create(), 'sanctum');
            $this->getJson('/api/v1/contest/moderation/submissions')->assertForbidden();
            $this->postJson("/api/v1/contest/moderation/submissions/{$id}/decision", ['revision' => 1, 'decision' => 'validated'])->assertForbidden();
        }
        $this->actingAs(User::factory()->role(UserRole::Admin)->create(), 'sanctum')
            ->getJson('/api/v1/contest/moderation/submissions')->assertOk();
    }
}
