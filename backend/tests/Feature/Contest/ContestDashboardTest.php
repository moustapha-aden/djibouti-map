<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Lot 7: read-only dashboard of the pilots. Two synthetic cities; the first one has an open
 * commune (43.14, 11.58) with 5 places, the second one a closed commune.
 */
class ContestDashboardTest extends TestCase
{
    use RefreshDatabase;

    private ContestCity $city;

    private ContestCity $otherCity;

    private ContestCommune $commune;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->city = ContestCity::factory()->open()->create(['display_name' => 'Ville A']);
        $this->otherCity = ContestCity::factory()->create(['display_name' => 'Ville B']);
        $this->commune = ContestCommune::factory()->open()->square(43.14, 11.58)->create(['city_id' => $this->city->id, 'capacity' => 5]);
        ContestCommune::factory()->square(43.30, 11.70)->create(['city_id' => $this->otherCity->id, 'capacity' => 8]);
    }

    private function seedActivity(): ContestSchool
    {
        $school = ContestSchool::factory()->create(['city_id' => $this->city->id, 'name' => 'Lycée test']);
        $author = ContestParticipant::factory()->create(['city_id' => $this->city->id, 'school_id' => $school->id, 'first_name' => 'Secretfirst', 'last_name' => 'Secretlast']);
        $teammate = ContestParticipant::factory()->create(['city_id' => $this->city->id, 'school_id' => $school->id]);
        ContestParticipant::factory()->minor()->create(['city_id' => $this->city->id]);
        ContestParticipant::factory()->create(['city_id' => $this->otherCity->id]);

        $this->actingAs($author->user, 'sanctum')->postJson('/api/v1/contest/teams', ['name' => 'Les curieux'])->assertSuccessful();
        $code = $author->membership()->first()->team->invite_code;
        $this->actingAs($teammate->user, 'sanctum')->postJson('/api/v1/contest/teams/join', ['invite_code' => $code])->assertSuccessful();
        $this->actingAs($author->user, 'sanctum')->putJson('/api/v1/contest/reservation', ['commune_id' => $this->commune->id])->assertOk();

        foreach (['validated', 'submitted'] as $status) {
            $id = $this->actingAs($author->user, 'sanctum')->post('/api/v1/contest/submissions', [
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
        }

        return $school;
    }

    public function test_only_pilots_and_administrators_see_the_dashboard(): void
    {
        $this->getJson('/api/v1/contest/dashboard')->assertUnauthorized();
        foreach ([UserRole::Moderator, UserRole::Juror, UserRole::Referent, UserRole::Cartographer, UserRole::Agent] as $role) {
            $this->actingAs(User::factory()->role($role)->create(), 'sanctum')->getJson('/api/v1/contest/dashboard')->assertForbidden();
        }
        $this->actingAs(ContestParticipant::factory()->create()->user, 'sanctum')->getJson('/api/v1/contest/dashboard')->assertForbidden();
        $this->actingAs(User::factory()->role(UserRole::Pilot)->create(), 'sanctum')->getJson('/api/v1/contest/dashboard')->assertOk();
        $this->actingAs(User::factory()->role(UserRole::Admin)->create(), 'sanctum')->getJson('/api/v1/contest/dashboard')->assertOk();
    }

    public function test_the_whole_country_figures_are_aggregated_without_any_name(): void
    {
        $school = $this->seedActivity();

        $response = $this->actingAs(User::factory()->role(UserRole::Pilot)->create(), 'sanctum')->getJson('/api/v1/contest/dashboard')->assertOk();
        $response->assertJsonPath('data.totals', [
            'participants' => 4, 'minors' => 1, 'consents_pending' => 1, 'teams' => 1, 'in_team' => 2, 'solo' => 2, 'with_reservation' => 2,
        ]);
        $response->assertJsonPath('data.places', ['offered' => 5, 'reserved' => 1, 'communes_open' => 1, 'communes_total' => 2, 'communes_covered' => 1]);
        $response->assertJsonPath('data.photos.validated', 1)->assertJsonPath('data.photos.submitted', 1)->assertJsonPath('data.photos.refused', 0);
        $response->assertJsonPath('data.judging.validated', 1)->assertJsonPath('data.judging.fully_scored', 0);
        $this->assertCount(30, $response->json('data.registrations'));
        $this->assertSame(4, array_sum(array_column($response->json('data.registrations'), 'count')));

        $cities = collect($response->json('data.by_city'))->keyBy('name');
        $this->assertSame(3, $cities['Ville A']['participants']);
        $this->assertSame(1, $cities['Ville A']['photos_validated']);
        $this->assertSame(0, $cities['Ville B']['places_offered']);

        $schools = collect($response->json('data.by_school'));
        $this->assertSame(['id' => $school->id, 'name' => 'Lycée test', 'city' => 'Ville A', 'participants' => 2, 'teams' => 1, 'photos_validated' => 1], $schools->firstWhere('id', $school->id));

        $communes = collect($response->json('data.by_commune'))->keyBy('id');
        $this->assertSame(['reserved' => 1, 'photos_sent' => 2, 'photos_validated' => 1], array_intersect_key($communes[$this->commune->id], array_flip(['reserved', 'photos_sent', 'photos_validated'])));

        $this->assertStringNotContainsString('Secretfirst', $response->getContent());
        $this->assertStringNotContainsString('Secretlast', $response->getContent());
    }

    public function test_the_city_filter_narrows_every_figure(): void
    {
        $this->seedActivity();

        $response = $this->actingAs(User::factory()->role(UserRole::Pilot)->create(), 'sanctum')
            ->getJson("/api/v1/contest/dashboard?city_id={$this->otherCity->id}")
            ->assertOk()
            ->assertJsonPath('data.totals.participants', 1)
            ->assertJsonPath('data.totals.teams', 0)
            ->assertJsonPath('data.places.offered', 0)
            ->assertJsonPath('data.places.communes_total', 1)
            ->assertJsonPath('data.photos.validated', 0)
            ->assertJsonCount(1, 'data.by_city')
            ->assertJsonCount(1, 'data.by_commune');
        $this->assertSame('Ville B', $response->json('data.by_city.0.name'));
    }
}
