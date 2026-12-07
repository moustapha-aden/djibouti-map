<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Communes of the contest = districts of the contest cities (synthetic squares only).
 */
class CommuneApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_public_sees_open_communes_and_the_staff_every_district_of_the_city(): void
    {
        $city = ContestCity::factory()->open()->create();
        $open = ContestCommune::factory()->open()->square(43.14, 11.58)->create(['city_id' => $city->id, 'capacity' => 4]);
        Neighborhood::factory()->count(2)->create(['district_id' => $open->district_id]);
        ContestCommune::factory()->square(43.15, 11.58)->create(['city_id' => $city->id]);
        District::factory()->create(['region_id' => $city->region_id]);

        $this->getJson("/api/v1/contest/communes?city_id={$city->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.commune_id', $open->id)
            ->assertJsonPath('data.0.remaining', 4)
            ->assertJsonPath('data.0.neighborhoods_count', 2);
        $this->getJson("/api/v1/contest/communes/geojson?city_id={$city->id}")
            ->assertOk()
            ->assertJsonCount(1, 'features')
            ->assertJsonPath('features.0.geometry.type', 'MultiPolygon');

        $this->actingAs(User::factory()->cartographer()->create(), 'sanctum')
            ->getJson("/api/v1/contest/communes?city_id={$city->id}")
            ->assertJsonCount(3, 'data');
    }

    public function test_a_cartographer_sets_places_and_opening_and_the_change_is_journaled(): void
    {
        $city = ContestCity::factory()->open()->create();
        $district = District::factory()->withSquare(43.14, 11.58, 0.005)->create(['region_id' => $city->region_id]);
        $bare = District::factory()->create(['region_id' => $city->region_id]);
        $this->actingAs(User::factory()->cartographer()->create(), 'sanctum');

        $this->patchJson("/api/v1/contest/communes/{$district->id}", ['capacity' => 12, 'is_open' => true])
            ->assertOk()
            ->assertJsonPath('data.capacity', 12)
            ->assertJsonPath('data.is_open', true);
        $this->assertDatabaseHas('contest_communes', ['district_id' => $district->id, 'city_id' => $city->id, 'capacity' => 12, 'is_open' => true]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'updated', 'subject_type' => 'contest_commune']);

        // No outline on the map: it cannot be opened (no invented boundary).
        $this->patchJson("/api/v1/contest/communes/{$bare->id}", ['is_open' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_open');
        // A district outside every contest city.
        $this->patchJson('/api/v1/contest/communes/'.District::factory()->create()->id, ['capacity' => 3])->assertNotFound();
    }

    public function test_places_cannot_go_below_the_reservations(): void
    {
        $city = ContestCity::factory()->open()->create();
        $commune = ContestCommune::factory()->open()->create(['city_id' => $city->id, 'capacity' => 3]);
        foreach (range(1, 2) as $ignored) {
            $participant = ContestParticipant::factory()->create(['city_id' => $city->id]);
            $this->actingAs($participant->user, 'sanctum')->putJson('/api/v1/contest/reservation', ['commune_id' => $commune->id])->assertOk();
        }

        $this->actingAs(User::factory()->cartographer()->create(), 'sanctum')
            ->patchJson("/api/v1/contest/communes/{$commune->district_id}", ['capacity' => 1])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('capacity');
    }

    public function test_only_the_contest_cartographers_change_communes(): void
    {
        $commune = ContestCommune::factory()->create();

        $this->patchJson("/api/v1/contest/communes/{$commune->district_id}", ['capacity' => 2])->assertUnauthorized();
        $this->actingAs(User::factory()->pilot()->create(), 'sanctum')
            ->patchJson("/api/v1/contest/communes/{$commune->district_id}", ['capacity' => 2])
            ->assertForbidden();
    }
}
