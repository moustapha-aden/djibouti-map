<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Models\ExcludedZone;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

class ExcludedZoneApiTest extends TestCase
{
    use GeometryFixtures;
    use RefreshDatabase;

    public function test_a_cartographer_draws_and_redraws_an_excluded_zone(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());

        $id = $this->postJson('/api/v1/contest/excluded-zones', ['name' => 'Zone test A', 'reason' => 'airport', 'geometry' => $this->square(43.15, 11.55, 0.01)])
            ->assertCreated()
            ->assertJsonPath('data.reason_label', 'Aéroport')
            ->assertJsonPath('data.geometry.type', 'MultiPolygon')
            ->json('data.id');

        $this->patchJson("/api/v1/contest/excluded-zones/{$id}", ['geometry' => $this->multiSquare(43.15, 11.55, 0.02)])->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'updated', 'subject_type' => 'contest_excluded_zone', 'subject_id' => $id]);

        $this->postJson('/api/v1/contest/excluded-zones', ['name' => 'Zone invalide', 'reason' => 'volcan', 'geometry' => $this->bowTie()])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason', 'geometry']);

        $this->deleteJson("/api/v1/contest/excluded-zones/{$id}")->assertNoContent();
        $this->assertDatabaseCount('contest_excluded_zones', 0);
    }

    public function test_excluded_zones_are_shown_to_the_contest_staff_only(): void
    {
        $city = ContestCity::factory()->create();
        ExcludedZone::factory()->create(['city_id' => $city->id]);
        ExcludedZone::factory()->square(43.30, 11.70)->create(['city_id' => null]);
        ExcludedZone::factory()->square(43.40, 11.80)->create(['city_id' => ContestCity::factory()->create()->id]);

        $this->getJson('/api/v1/contest/excluded-zones')->assertUnauthorized();
        foreach ([User::factory()->participant()->create(), User::factory()->role(UserRole::Agent)->create(), User::factory()->role(UserRole::Juror)->create()] as $user) {
            $this->actingAs($user)->getJson('/api/v1/contest/excluded-zones')->assertForbidden();
        }

        foreach ([UserRole::Cartographer, UserRole::Moderator, UserRole::Pilot, UserRole::Admin] as $role) {
            $this->actingAs(User::factory()->role($role)->create())
                // The zone of the city plus the zone without city (applies everywhere).
                ->getJson("/api/v1/contest/excluded-zones?city_id={$city->id}")
                ->assertOk()
                ->assertJsonCount(2, 'data');
        }
        $this->getJson('/api/v1/contest/excluded-zones/geojson')->assertOk()->assertJsonCount(3, 'features');
    }
}
