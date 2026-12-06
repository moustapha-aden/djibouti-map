<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use App\Modules\UrbanInfrastructure\Models\Facility;
use App\Modules\Users\Support\DataAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

/**
 * Backend enforcement of the roles: reading is public, writing needs the
 * manage-geography permission, official data is reserved to administrators.
 */
class AuthorizationTest extends TestCase
{
    use GeometryFixtures, RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function region(array $overrides = []): array
    {
        return ['name' => 'Région test', 'code' => 'RT-1', ...$overrides];
    }

    /**
     * @return array<string, mixed>
     */
    private function facility(array $overrides = []): array
    {
        return ['name' => 'École test', 'category' => 'education', 'longitude' => 43.145, 'latitude' => 11.589, ...$overrides];
    }

    public function test_reading_stays_public(): void
    {
        $region = Region::factory()->create();
        Facility::factory()->create();

        foreach (['/api/v1/regions', "/api/v1/regions/{$region->id}", '/api/v1/regions/geojson', '/api/v1/facilities',
            '/api/v1/facilities/geojson', '/api/v1/facilities/summary', '/api/v1/geography/summary', '/api/v1/geography/search?q=test'] as $url) {
            $this->getJson($url)->assertOk();
        }
    }

    public function test_a_visitor_cannot_write_anything(): void
    {
        $region = Region::factory()->create();
        $facility = Facility::factory()->create();

        $this->postJson('/api/v1/regions', $this->region())->assertUnauthorized()->assertJsonPath('message', 'Connectez-vous pour effectuer cette action.');
        $this->patchJson("/api/v1/regions/{$region->id}", ['name' => 'Piraté'])->assertUnauthorized();
        $this->deleteJson("/api/v1/regions/{$region->id}")->assertUnauthorized();
        $this->postJson('/api/v1/districts', ['name' => 'D', 'code' => 'D-1', 'region_id' => $region->id])->assertUnauthorized();
        $this->postJson('/api/v1/neighborhoods', ['name' => 'Q', 'code' => 'Q-1', 'district_id' => 1])->assertUnauthorized();
        $this->postJson('/api/v1/facilities', $this->facility())->assertUnauthorized();
        $this->deleteJson("/api/v1/facilities/{$facility->id}")->assertUnauthorized();
        $this->post('/api/v1/geography/region/import', [], ['Accept' => 'application/json'])->assertUnauthorized();

        $this->assertDatabaseHas('regions', ['id' => $region->id, 'name' => $region->name]);
        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_a_reader_cannot_write(): void
    {
        $region = Region::factory()->create();
        $this->actingAs(User::factory()->pilot()->create());

        $this->postJson('/api/v1/regions', $this->region())->assertForbidden();
        $this->patchJson("/api/v1/regions/{$region->id}", ['name' => 'Modifié'])->assertForbidden();
        $this->deleteJson("/api/v1/regions/{$region->id}")->assertForbidden()->assertJsonPath('message', 'Votre compte ne permet pas cette action.');
        $this->postJson('/api/v1/facilities', $this->facility())->assertForbidden();
        $this->post('/api/v1/geography/region/import', [], ['Accept' => 'application/json'])->assertForbidden();

        $this->assertDatabaseHas('regions', ['id' => $region->id, 'name' => $region->name]);
    }

    public function test_a_deactivated_manager_loses_every_permission(): void
    {
        $this->actingAs(User::factory()->cartographer()->inactive()->create());

        $this->postJson('/api/v1/regions', $this->region())->assertForbidden();
        $this->assertDatabaseCount('regions', 0);
    }

    public function test_a_manager_creates_updates_and_deletes_non_official_data(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());

        $id = $this->postJson('/api/v1/regions', $this->region())->assertCreated()->assertJsonPath('data.data_status', 'pending')->json('data.id');
        $this->patchJson("/api/v1/regions/{$id}", ['name' => 'Renommée', 'data_status' => 'imported'])->assertOk();
        $this->postJson('/api/v1/districts', ['name' => 'District', 'code' => 'D-1', 'region_id' => $id])->assertCreated();
        $facilityId = $this->postJson('/api/v1/facilities', $this->facility())->assertCreated()->json('data.id');
        $this->patchJson("/api/v1/facilities/{$facilityId}", ['name' => 'École renommée'])->assertOk();
        $this->deleteJson("/api/v1/facilities/{$facilityId}")->assertNoContent();
    }

    public function test_a_manager_cannot_give_the_official_status(): void
    {
        $region = Region::factory()->create();
        $this->actingAs(User::factory()->cartographer()->create());

        $this->postJson('/api/v1/regions', $this->region(['data_status' => 'official', 'source' => 'Décret']))
            ->assertForbidden()->assertJsonPath('message', DataAccess::OFFICIAL_STATUS);
        $this->patchJson("/api/v1/regions/{$region->id}", ['data_status' => 'official', 'source' => 'Décret'])
            ->assertForbidden()->assertJsonPath('message', DataAccess::OFFICIAL_STATUS);
        $this->postJson('/api/v1/facilities', $this->facility(['data_status' => 'official', 'source' => 'Ministère']))
            ->assertForbidden();

        $this->assertDatabaseMissing('regions', ['data_status' => 'official']);
        $this->assertDatabaseCount('facilities', 0);
    }

    public function test_a_manager_cannot_modify_or_delete_official_data(): void
    {
        $region = Region::factory()->create(['data_status' => 'official', 'source' => 'Décret']);
        $district = District::factory()->for($region)->create(['data_status' => 'official', 'source' => 'Décret']);
        $facility = Facility::factory()->create(['data_status' => 'official', 'source' => 'Ministère']);
        $this->actingAs(User::factory()->cartographer()->create());

        $this->patchJson("/api/v1/regions/{$region->id}", ['name' => 'Modifiée'])->assertForbidden()->assertJsonPath('message', DataAccess::OFFICIAL_RECORD);
        $this->patchJson("/api/v1/regions/{$region->id}", ['data_status' => 'pending'])->assertForbidden();
        $this->deleteJson("/api/v1/districts/{$district->id}")->assertForbidden()->assertJsonPath('message', DataAccess::OFFICIAL_RECORD);
        $this->patchJson("/api/v1/facilities/{$facility->id}", ['name' => 'Modifié'])->assertForbidden();
        $this->deleteJson("/api/v1/facilities/{$facility->id}")->assertForbidden();

        $this->assertDatabaseHas('regions', ['id' => $region->id, 'name' => $region->name, 'data_status' => 'official']);
        $this->assertDatabaseHas('districts', ['id' => $district->id]);
        $this->assertDatabaseHas('facilities', ['id' => $facility->id, 'data_status' => 'official']);
    }

    public function test_an_administrator_certifies_and_manages_official_data(): void
    {
        $region = Region::factory()->create();
        $this->actingAs(User::factory()->admin()->create());

        $this->patchJson("/api/v1/regions/{$region->id}", ['data_status' => 'official', 'source' => 'Décret n° test'])
            ->assertOk()->assertJsonPath('data.data_status', 'official');
        $this->patchJson("/api/v1/regions/{$region->id}", ['name' => 'Corrigée'])->assertOk();
        $this->deleteJson("/api/v1/regions/{$region->id}")->assertNoContent();
    }

    public function test_a_manager_can_import_but_a_reader_cannot(): void
    {
        $file = fn (): UploadedFile => UploadedFile::fake()->createWithContent('regions.geojson', json_encode([
            'type' => 'FeatureCollection',
            'features' => [['type' => 'Feature', 'properties' => ['name' => 'Importée', 'code' => 'IMP-1'], 'geometry' => $this->square()]],
        ]));

        $this->actingAs(User::factory()->pilot()->create())
            ->post('/api/v1/geography/region/import', ['file' => $file(), 'source' => 'Test'], ['Accept' => 'application/json'])
            ->assertForbidden();

        $this->actingAs(User::factory()->cartographer()->create())
            ->post('/api/v1/geography/region/import', ['file' => $file(), 'source' => 'Test'], ['Accept' => 'application/json'])
            ->assertCreated();
        $this->assertDatabaseHas('regions', ['code' => 'IMP-1', 'data_status' => 'imported']);
    }

    public function test_administration_routes_are_reserved_to_administrators(): void
    {
        $this->getJson('/api/v1/admin/users')->assertUnauthorized();
        $this->getJson('/api/v1/admin/audit-logs')->assertUnauthorized();

        foreach ([User::factory()->pilot()->create(), User::factory()->cartographer()->create(), User::factory()->admin()->inactive()->create()] as $user) {
            $this->actingAs($user)->getJson('/api/v1/admin/users')->assertForbidden();
            $this->actingAs($user)->getJson('/api/v1/admin/audit-logs')->assertForbidden();
        }

        $this->actingAs(User::factory()->admin()->create())->getJson('/api/v1/admin/users')->assertOk();
        $this->getJson('/api/v1/admin/audit-logs')->assertOk();
    }
}
