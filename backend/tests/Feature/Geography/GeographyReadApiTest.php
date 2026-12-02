<?php

namespace Tests\Feature\Geography;

use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * GeoJSON export, cross-level search and data coverage summary.
 */
class GeographyReadApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_geojson_endpoint_returns_a_feature_collection_of_areas_with_geometry(): void
    {
        $region = Region::factory()->withSquare()->create(['name' => 'Cartographiée']);
        Region::factory()->create(['name' => 'Sans géométrie']);

        $response = $this->get('/api/v1/regions/geojson')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/geo+json')
            ->assertJsonPath('type', 'FeatureCollection')
            ->assertJsonCount(1, 'features')
            ->assertJsonPath('features.0.type', 'Feature')
            ->assertJsonPath('features.0.id', $region->id)
            ->assertJsonPath('features.0.geometry.type', 'MultiPolygon')
            ->assertJsonPath('features.0.properties', [
                'id' => $region->id,
                'level' => 'region',
                'name' => 'Cartographiée',
                'code' => $region->code,
                'data_status' => 'pending',
                'parent_id' => null,
                'position_only' => false,
            ]);

        $ring = $response->json('features.0.geometry.coordinates.0.0');
        $this->assertSame($ring[0], end($ring), 'Rings must be closed');
    }

    public function test_child_level_geojson_exposes_the_parent_id(): void
    {
        $neighborhood = Neighborhood::factory()->withSquare()->create();

        $this->getJson('/api/v1/neighborhoods/geojson')
            ->assertJsonPath('features.0.properties.level', 'neighborhood')
            ->assertJsonPath('features.0.properties.parent_id', $neighborhood->district_id);

        $this->getJson('/api/v1/districts/geojson')->assertJsonCount(0, 'features');
    }

    public function test_empty_levels_return_an_empty_feature_collection(): void
    {
        $this->getJson('/api/v1/regions/geojson')->assertExactJson(['type' => 'FeatureCollection', 'features' => []]);
    }

    public function test_search_spans_every_level_and_includes_the_parent_name(): void
    {
        $region = Region::factory()->create(['name' => 'Balbala Région test']);
        $district = District::factory()->for($region)->create(['name' => 'Balbala District test']);
        Neighborhood::factory()->for($district)->withSquare()->create(['name' => 'Balbala Quartier test']);
        Region::factory()->create(['name' => 'Sans rapport']);

        $response = $this->getJson('/api/v1/geography/search?q=balbala')->assertOk()->assertJsonCount(3, 'data');

        $results = collect($response->json('data'))->keyBy('level');
        $this->assertNull($results['region']['parent_name']);
        $this->assertSame('Balbala Région test', $results['district']['parent_name']);
        $this->assertTrue($results['neighborhood']['has_geometry']);
        $this->assertFalse($results['region']['has_geometry']);
    }

    public function test_search_requires_at_least_two_characters(): void
    {
        $this->getJson('/api/v1/geography/search?q=a')->assertJsonValidationErrors(['q']);
    }

    public function test_summary_reports_coverage_and_status_per_level(): void
    {
        Region::factory()->withSquare()->create(['data_status' => 'official', 'source' => 'Test']);
        Region::factory()->create(['data_status' => 'imported', 'source' => 'Test']);
        Region::factory()->create();

        $this->getJson('/api/v1/geography/summary')
            ->assertOk()
            ->assertJsonPath('data.region', [
                'total' => 3,
                'with_geometry' => 1,
                'by_status' => ['official' => 1, 'imported' => 1, 'pending' => 1],
            ])
            ->assertJsonPath('data.neighborhood.total', 0)
            ->assertJsonPath('data.neighborhood.with_geometry', 0);
    }
}
