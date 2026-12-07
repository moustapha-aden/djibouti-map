<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestSetting;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Synthetic square commune (43.14, 11.58) → (43.145, 11.585); photos sent through the API,
 * then marked validated (moderation is covered by ModerationApiTest).
 */
class JudgingApiTest extends TestCase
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

    private function photo(string $status = 'validated'): int
    {
        $participant = ContestParticipant::factory()->create(['city_id' => $this->city->id, 'first_name' => 'Hodan', 'last_name' => 'Secretname']);
        $this->actingAs($participant->user, 'sanctum')->putJson('/api/v1/contest/reservation', ['commune_id' => $this->commune->id])->assertOk();
        $id = $this->post('/api/v1/contest/submissions', [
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

    private function juror(): User
    {
        return User::factory()->role(UserRole::Juror)->create();
    }

    private function openJudging(bool $open = true): void
    {
        ContestSetting::query()->updateOrCreate(['key' => ContestSettingKey::JudgingOpen], ['value' => $open]);
    }

    /** @return array<string, int> */
    private function marks(int $photo = 8, int $heritage = 7, int $story = 6): array
    {
        return ['photo_quality' => $photo, 'heritage_interest' => $heritage, 'story_quality' => $story];
    }

    public function test_jurors_see_validated_photos_without_anything_about_the_author(): void
    {
        $id = $this->photo();
        $this->photo('submitted');
        $this->photo('withdrawn');

        $response = $this->actingAs($this->juror(), 'sanctum')->getJson('/api/v1/contest/judging/photos')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.position.0', 43.141)
            ->assertJsonPath('data.0.my_score', null)
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.scored', 0);

        $participant = Submission::query()->findOrFail($id)->participant;
        foreach (['Secretname', 'Hodan', 'pseudonym', 'author', 'minor', 'team', (string) $participant->pseudonym, (string) $participant->user->phone] as $forbidden) {
            $this->assertStringNotContainsString($forbidden, $response->getContent());
        }
        $this->get("/api/v1/contest/judging/photos/{$id}/photo?size=thumb")->assertOk();
    }

    public function test_a_juror_scores_while_judging_is_open_and_sees_only_their_own_scores(): void
    {
        $id = $this->photo();
        $first = $this->juror();
        $second = $this->juror();

        $this->actingAs($first, 'sanctum')->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks())->assertConflict();

        $this->openJudging();
        $this->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks())->assertOk()->assertJsonPath('data.my_score.total', 21);
        $this->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks(10, 10, 9))->assertOk()->assertJsonPath('data.my_score.total', 29);
        $this->getJson('/api/v1/contest/judging/photos?filter=scored')->assertJsonCount(1, 'data')->assertJsonPath('meta.scored', 1);
        $this->getJson('/api/v1/contest/judging/photos?filter=to_score')->assertJsonCount(0, 'data');

        $this->actingAs($second, 'sanctum')->getJson('/api/v1/contest/judging/photos')->assertJsonPath('data.0.my_score', null);

        $this->assertDatabaseCount('contest_scores', 1);
        $this->assertDatabaseHas('audit_logs', ['action' => 'scored', 'subject_id' => $id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'score_changed', 'subject_id' => $id]);

        $this->openJudging(false);
        $this->actingAs($first, 'sanctum')->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks())->assertConflict();
    }

    public function test_marks_are_whole_numbers_from_zero_to_ten(): void
    {
        $id = $this->photo();
        $this->openJudging();

        $this->actingAs($this->juror(), 'sanctum')
            ->putJson("/api/v1/contest/judging/photos/{$id}/score", ['photo_quality' => 11, 'heritage_interest' => 7.5, 'story_quality' => -1])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['photo_quality', 'heritage_interest', 'story_quality']);
    }

    public function test_photos_outside_the_jury_cannot_be_scored(): void
    {
        $id = $this->photo('submitted');
        $this->openJudging();

        $this->actingAs($this->juror(), 'sanctum')->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks())->assertNotFound();
        $this->getJson("/api/v1/contest/judging/photos/{$id}")->assertNotFound();
    }

    public function test_judging_cannot_be_closed_while_a_photo_lacks_scores(): void
    {
        $id = $this->photo();
        $this->openJudging();
        ContestSetting::query()->create(['key' => ContestSettingKey::MinScoresPerPhoto, 'value' => 2]);
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/contest/judging/state', ['open' => false])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['judging_open' => '1 photo']);

        foreach ([$this->juror(), $this->juror()] as $juror) {
            $this->actingAs($juror, 'sanctum')->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks())->assertOk();
        }

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/contest/judging/progress')
            ->assertOk()
            ->assertJsonPath('data.below_minimum', 0)
            ->assertJsonCount(2, 'data.jurors')
            ->assertJsonPath('data.jurors.0.scored', 1);
        $this->putJson('/api/v1/contest/judging/state', ['open' => false])->assertOk()->assertJsonPath('data.judging_open', false);
        $this->assertDatabaseHas('audit_logs', ['action' => 'contest_settings_updated']);
    }

    public function test_only_jurors_score_and_only_administrators_steer_judging(): void
    {
        $id = $this->photo();
        $this->openJudging();
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/contest/judging/photos')->assertUnauthorized();
        // The administrator has every permission except judging.
        foreach ([UserRole::Admin, UserRole::Moderator, UserRole::Pilot] as $role) {
            $this->actingAs(User::factory()->role($role)->create(), 'sanctum');
            $this->getJson('/api/v1/contest/judging/photos')->assertForbidden();
            $this->putJson("/api/v1/contest/judging/photos/{$id}/score", $this->marks())->assertForbidden();
        }
        $this->actingAs($this->juror(), 'sanctum');
        $this->getJson('/api/v1/contest/judging/progress')->assertForbidden();
        $this->putJson('/api/v1/contest/judging/state', ['open' => false])->assertForbidden();
    }
}
