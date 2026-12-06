<?php

namespace Tests\Feature\Geography;

use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\ActsAsAdministrator;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

class RegionApiTest extends TestCase
{
    use ActsAsAdministrator, GeometryFixtures, RefreshDatabase;

    public function test_it_lists_regions_with_children_count_and_geometry_flag(): void
    {
        $withGeometry = Region::factory()->withSquare()->create(['name' => 'Alpha']);
        Region::factory()->create(['name' => 'Beta']);
        District::factory()->count(2)->for($withGeometry)->create();

        $this->getJson('/api/v1/regions')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.name', 'Alpha')
            ->assertJsonPath('data.0.level', 'region')
            ->assertJsonPath('data.0.has_geometry', true)
            ->assertJsonPath('data.0.children_count', 2)
            ->assertJsonPath('data.1.has_geometry', false)
            ->assertJsonMissingPath('data.0.geometry');
    }

    public function test_it_filters_regions_by_search_term_and_status(): void
    {
        Region::factory()->create(['name' => 'Tadjourah test', 'data_status' => 'official', 'source' => 'Source A']);
        Region::factory()->create(['name' => 'Autre']);

        $this->getJson('/api/v1/regions?q=tadj')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Tadjourah test');
        $this->getJson('/api/v1/regions?data_status=official')->assertJsonCount(1, 'data');
    }

    public function test_it_creates_a_region_without_geometry_as_pending(): void
    {
        $this->postJson('/api/v1/regions', ['name' => 'Sans limites', 'code' => 'R-01'])
            ->assertCreated()
            ->assertJsonPath('data.data_status', 'pending')
            ->assertJsonPath('data.has_geometry', false)
            ->assertJsonPath('data.geometry', null)
            ->assertJsonPath('data.area_km2', null);
    }

    public function test_it_creates_a_region_with_a_polygon_stored_as_multipolygon(): void
    {
        $response = $this->postJson('/api/v1/regions', [
            'name' => 'Avec limites',
            'code' => 'R-02',
            'data_status' => 'imported',
            'source' => 'Fichier de test',
            'geometry' => $this->square(43.0, 11.5, 0.1),
        ])->assertCreated();

        $response->assertJsonPath('data.has_geometry', true)
            ->assertJsonPath('data.geometry.type', 'MultiPolygon');
        $this->assertEqualsWithDelta([43.0, 11.5, 43.1, 11.6], $response->json('data.bbox'), 1e-9);

        // ~0.1° × 0.1° at 11.5° N ≈ 11.1 km × 10.9 km
        $this->assertEqualsWithDelta(120.6, $response->json('data.area_km2'), 1.0);
        $this->assertDatabaseHas('regions', ['code' => 'R-02', 'data_status' => 'imported']);
    }

    public function test_it_shows_a_region_with_geometry_and_returns_404_for_unknown_ids(): void
    {
        $region = Region::factory()->withSquare()->create();

        $this->getJson("/api/v1/regions/{$region->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $region->id)
            ->assertJsonPath('data.geometry.type', 'MultiPolygon')
            ->assertJsonStructure(['data' => ['bbox', 'area_km2', 'children_count', 'created_at', 'updated_at']]);

        $this->getJson('/api/v1/regions/999999')->assertNotFound()->assertJsonStructure(['message']);
    }

    public function test_it_updates_attributes_replaces_and_removes_the_geometry(): void
    {
        $region = Region::factory()->create(['code' => 'R-03']);

        $this->putJson("/api/v1/regions/{$region->id}", ['name' => 'Renommée', 'geometry' => $this->multiSquare()])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renommée')
            ->assertJsonPath('data.code', 'R-03')
            ->assertJsonPath('data.has_geometry', true);

        // Absent geometry key = unchanged
        $this->patchJson("/api/v1/regions/{$region->id}", ['description' => 'Texte'])
            ->assertJsonPath('data.has_geometry', true);

        // Explicit null = removed ("missing geographic data")
        $this->patchJson("/api/v1/regions/{$region->id}", ['geometry' => null])
            ->assertOk()
            ->assertJsonPath('data.has_geometry', false);
    }

    public function test_code_must_be_unique_and_well_formed(): void
    {
        Region::factory()->create(['code' => 'R-04']);

        $this->postJson('/api/v1/regions', ['name' => 'Doublon', 'code' => 'R-04'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => 'déjà utilisé']);

        $this->postJson('/api/v1/regions', ['name' => 'Espaces', 'code' => 'R 05'])
            ->assertJsonValidationErrors(['code']);

        $this->postJson('/api/v1/regions', [])->assertJsonValidationErrors(['name', 'code']);
    }

    public function test_an_official_region_requires_a_source(): void
    {
        $this->postJson('/api/v1/regions', ['name' => 'Officielle', 'code' => 'R-06', 'data_status' => 'official'])
            ->assertJsonValidationErrors(['source' => 'source']);

        $this->postJson('/api/v1/regions', ['name' => 'Statut', 'code' => 'R-07', 'data_status' => 'unknown'])
            ->assertJsonValidationErrors(['data_status']);
    }

    public function test_it_deletes_an_empty_region(): void
    {
        $region = Region::factory()->create();

        $this->deleteJson("/api/v1/regions/{$region->id}")->assertNoContent();
        $this->assertDatabaseMissing('regions', ['id' => $region->id]);
    }

    public function test_it_refuses_to_delete_a_region_that_still_has_districts(): void
    {
        $region = Region::factory()->create(['name' => 'Protégée']);
        District::factory()->for($region)->create();

        $this->deleteJson("/api/v1/regions/{$region->id}")
            ->assertConflict()
            ->assertJsonPath('children_count', 1)
            ->assertJsonPath('message', fn (string $message): bool => str_contains($message, 'Protégée'));

        $this->assertDatabaseHas('regions', ['id' => $region->id]);
    }
}
