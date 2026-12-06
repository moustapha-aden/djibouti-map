<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestSetting;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\ContestTerritory\Models\Sector;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Synthetic squares only: the sector covers (43.14, 11.58) → (43.145, 11.585).
 */
class SubmissionApiTest extends TestCase
{
    use RefreshDatabase;

    private ContestCity $city;

    private Sector $sector;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->city = ContestCity::factory()->open()->create();
        $this->sector = Sector::factory()->published()->square(43.14, 11.58)->create(['city_id' => $this->city->id, 'capacity' => 3]);
    }

    private function participant(bool $minor = false, bool $reserved = true): ContestParticipant
    {
        $factory = ContestParticipant::factory();
        $participant = ($minor ? $factory->minor() : $factory)->create(['city_id' => $this->city->id]);
        if ($reserved) {
            $this->as($participant)->putJson('/api/v1/contest/reservation', ['sector_id' => $this->sector->id])->assertOk();
        }

        return $participant;
    }

    private function as(ContestParticipant $participant): static
    {
        return $this->actingAs($participant->user, 'sanctum');
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return [
            'client_uuid' => (string) Str::uuid(),
            'category' => 'monuments',
            'title' => 'La porte du vieux marché',
            'local_name' => 'Suuqa',
            'local_language' => 'so',
            'story' => 'Mon grand-père vendait ici le matin, avant que le marché ne soit rebâti.',
            'people_declaration' => 'none',
            'photo' => UploadedFile::fake()->image('photo.jpg', 800, 600),
            'longitude' => 43.141,
            'latitude' => 11.581,
            'accuracy_m' => 8,
            'captured_at' => now()->subMinutes(10)->toIso8601String(),
            ...$overrides,
        ];
    }

    public function test_a_photo_inside_the_reserved_sector_is_received_with_its_files_and_journaled(): void
    {
        $participant = $this->participant();

        $response = $this->as($participant)->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.sector.code', $this->sector->code)
            ->assertJsonPath('data.distance_to_sector_m', 0)
            ->assertJsonPath('data.refusal_reason', null);

        $revision = Submission::query()->sole()->currentRevision;
        Storage::disk('local')->assertExists($revision->photo_path);
        Storage::disk('local')->assertExists($revision->thumbnail_path);
        $this->assertNotNull($revision->sector_version_id);
        $this->assertDatabaseHas('audit_logs', ['action' => 'submitted', 'subject_type' => 'contest_submission']);

        $this->get($response->json('data.thumbnail_url'))->assertOk()->assertHeader('Content-Type', 'image/jpeg');
    }

    public function test_sending_the_same_client_uuid_twice_never_creates_a_duplicate(): void
    {
        $participant = $this->participant();
        $uuid = (string) Str::uuid();

        $this->as($participant)->post('/api/v1/contest/submissions', $this->payload(['client_uuid' => $uuid]), ['Accept' => 'application/json'])->assertCreated();
        $this->post('/api/v1/contest/submissions', $this->payload(['client_uuid' => $uuid]), ['Accept' => 'application/json'])->assertOk();

        $this->assertDatabaseCount('contest_submissions', 1);

        $this->as($this->participant())->post('/api/v1/contest/submissions', $this->payload(['client_uuid' => $uuid]), ['Accept' => 'application/json'])->assertConflict();
    }

    public function test_a_photo_outside_the_sector_or_in_an_excluded_zone_is_refused_without_its_file(): void
    {
        $participant = $this->participant();
        ExcludedZone::factory()->square(43.143, 11.583, 0.001)->create();

        $this->as($participant)->post('/api/v1/contest/submissions', $this->payload(['longitude' => 43.16]), ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'refused')
            ->assertJsonPath('data.refusal_reason', 'Photo prise en dehors de votre secteur.')
            ->assertJsonPath('data.photo_url', null);

        $this->post('/api/v1/contest/submissions', $this->payload(['longitude' => 43.1435, 'latitude' => 11.5835]), ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'refused');

        $this->assertSame(['outside_sector', 'excluded_zone'], Submission::query()->orderBy('id')->pluck('refusal_reason')->map->value->all());
        $this->assertEmpty(Storage::disk('local')->allFiles());
        $this->assertDatabaseHas('audit_logs', ['action' => 'refused', 'subject_type' => 'contest_submission']);
    }

    public function test_a_photo_within_the_gps_tolerance_is_accepted(): void
    {
        // About 20 m east of the sector edge (tolerance: 30 m).
        $this->as($this->participant())->post('/api/v1/contest/submissions', $this->payload(['longitude' => 43.14518]), ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'submitted');
    }

    public function test_photos_without_reservation_or_beyond_the_cap_are_refused(): void
    {
        $this->as($this->participant(reserved: false))->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])
            ->assertJsonPath('data.refusal_reason', "Aucun secteur n'était réservé au moment de l'envoi.");

        ContestSetting::query()->create(['key' => ContestSettingKey::MaxPhotosPerParticipant, 'value' => 2]);
        $participant = $this->participant();
        $this->as($participant);
        foreach (['submitted', 'submitted', 'refused'] as $expected) {
            $this->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->assertJsonPath('data.status', $expected);
        }
        $this->assertSame('cap_reached', Submission::query()->latest('id')->first()->refusal_reason->value);
    }

    public function test_a_minor_waiting_for_parental_consent_cannot_send(): void
    {
        $minor = $this->participant(minor: true, reserved: false);

        $this->as($minor)->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->assertForbidden();
        $this->assertDatabaseCount('contest_submissions', 0);
    }

    public function test_the_request_is_validated(): void
    {
        $this->as($this->participant())->post('/api/v1/contest/submissions', $this->payload([
            'story' => 'Trop court',
            'photo' => UploadedFile::fake()->create('photo.png', 100, 'image/png'),
            'captured_at' => now()->subDays(40)->toIso8601String(),
            'local_language' => 'xx',
        ]), ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['story', 'photo', 'captured_at', 'local_language']);
    }

    public function test_only_participants_send_and_see_their_own_photos(): void
    {
        $this->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->assertUnauthorized();
        $this->actingAs(User::factory()->pilot()->create(), 'sanctum')
            ->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->assertForbidden();

        $owner = $this->participant();
        $id = $this->as($owner)->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->json('data.id');
        $this->getJson('/api/v1/contest/submissions')->assertOk()->assertJsonCount(1, 'data');

        $this->as($this->participant())->getJson('/api/v1/contest/submissions')->assertOk()->assertJsonCount(0, 'data');
        $this->get("/api/v1/contest/submissions/{$id}/photo")->assertForbidden();
    }

    public function test_the_territory_gives_the_sector_zones_and_counters(): void
    {
        $participant = $this->participant();
        ExcludedZone::factory()->create(['city_id' => $this->city->id]);

        $this->as($participant)->getJson('/api/v1/contest/me/territory')
            ->assertOk()
            ->assertJsonPath('data.sector.id', $this->sector->id)
            ->assertJsonPath('data.sector.geometry.type', 'Polygon')
            ->assertJsonCount(1, 'data.excluded_zones')
            ->assertJsonPath('data.gps_tolerance_m', 30)
            ->assertJsonPath('data.max_photos', 10)
            ->assertJsonPath('data.photos_counted', 0);
    }

    public function test_after_a_photo_the_group_can_no_longer_change_sector_or_join_a_team(): void
    {
        $participant = $this->participant();
        $other = Sector::factory()->published()->square(43.15, 11.58)->create(['city_id' => $this->city->id]);
        $this->as($participant)->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->assertCreated();

        $this->putJson('/api/v1/contest/reservation', ['sector_id' => $other->id])->assertConflict();
        $this->deleteJson('/api/v1/contest/reservation')->assertConflict();
        $this->postJson('/api/v1/contest/teams', ['name' => 'Trop tard'])->assertConflict();
    }

    public function test_a_correction_is_only_possible_when_asked_and_adds_a_revision(): void
    {
        $participant = $this->participant();
        $id = $this->as($participant)->post('/api/v1/contest/submissions', $this->payload(), ['Accept' => 'application/json'])->json('data.id');

        $this->post("/api/v1/contest/submissions/{$id}/correction", ['title' => 'Nouveau titre'], ['Accept' => 'application/json'])->assertConflict();

        Submission::query()->whereKey($id)->update(['status' => SubmissionStatus::CorrectionRequested->value]);

        $this->post("/api/v1/contest/submissions/{$id}/correction", [
            'title' => 'Nouveau titre',
            'photo' => UploadedFile::fake()->image('photo.jpg', 800, 600),
            'longitude' => 43.142,
            'latitude' => 11.582,
            'captured_at' => now()->toIso8601String(),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.title', 'Nouveau titre')
            ->assertJsonPath('data.revision', 2);

        $this->assertDatabaseCount('contest_submission_revisions', 2);
        $this->assertDatabaseHas('audit_logs', ['action' => 'corrected', 'subject_type' => 'contest_submission']);
    }
}
