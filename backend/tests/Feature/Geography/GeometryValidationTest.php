<?php

namespace Tests\Feature\Geography;

use App\Modules\Regions\Models\Region;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\ActsAsAdministrator;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

/**
 * Geometries are checked with PostGIS before being stored.
 */
class GeometryValidationTest extends TestCase
{
    use ActsAsAdministrator, GeometryFixtures, RefreshDatabase;

    private function createRegion(mixed $geometry): TestResponse
    {
        return $this->postJson('/api/v1/regions', ['name' => 'Test', 'code' => 'G-'.uniqid(), 'geometry' => $geometry]);
    }

    public function test_self_intersecting_polygons_are_rejected_with_the_postgis_reason(): void
    {
        $this->createRegion($this->bowTie())
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['geometry' => 'Self-intersection']);

        $this->assertDatabaseCount('regions', 0);
    }

    public function test_non_polygon_types_are_rejected(): void
    {
        $this->createRegion(['type' => 'Point', 'coordinates' => [43.14, 11.58]])
            ->assertJsonValidationErrors(['geometry' => 'Polygon ou MultiPolygon attendu']);

        $this->createRegion(['type' => 'LineString', 'coordinates' => [[43.1, 11.5], [43.2, 11.6]]])
            ->assertJsonValidationErrors(['geometry']);
    }

    public function test_geometries_outside_djibouti_are_rejected(): void
    {
        // Paris
        $this->createRegion($this->square(2.35, 48.85))
            ->assertJsonValidationErrors(['geometry' => 'emprise de Djibouti']);
    }

    public function test_swapped_longitude_and_latitude_are_detected(): void
    {
        $swapped = $this->square(11.58, 43.14); // lat/lng inverted
        $this->createRegion($swapped)->assertJsonValidationErrors(['geometry' => 'longitude/latitude']);
    }

    public function test_malformed_geojson_is_rejected(): void
    {
        $this->createRegion(['type' => 'Polygon'])->assertJsonValidationErrors(['geometry']);
        $this->createRegion(['type' => 'Polygon', 'coordinates' => [[[43.1, 11.5], [43.2]]]])
            ->assertJsonValidationErrors(['geometry' => 'Coordonnées mal formées']);
        $this->createRegion('not-an-object')->assertJsonValidationErrors(['geometry']);
    }

    public function test_a_foreign_coordinate_reference_system_is_rejected(): void
    {
        $geometry = $this->square() + ['crs' => ['type' => 'name', 'properties' => ['name' => 'EPSG:32638']]];

        $this->createRegion($geometry)->assertJsonValidationErrors(['geometry' => 'WGS 84']);
    }

    public function test_an_explicit_wgs84_crs_is_accepted(): void
    {
        $geometry = $this->square() + ['crs' => ['type' => 'name', 'properties' => ['name' => 'urn:ogc:def:crs:OGC:1.3:CRS84']]];

        $this->createRegion($geometry)->assertCreated();
    }

    public function test_the_database_rejects_invalid_geometries_even_bypassing_the_api(): void
    {
        $region = Region::factory()->create();

        $this->expectException(QueryException::class);
        DB::update(
            "UPDATE regions SET geometry = ST_Multi(ST_GeomFromText('POLYGON((43.10 11.50, 43.20 11.60, 43.20 11.50, 43.10 11.60, 43.10 11.50))', 4326)) WHERE id = ?",
            [$region->id],
        );
    }

    public function test_the_database_rejects_another_srid(): void
    {
        $region = Region::factory()->create();

        $this->expectException(QueryException::class);
        DB::update(
            "UPDATE regions SET geometry = ST_Multi(ST_GeomFromText('POLYGON((0 0, 1 0, 1 1, 0 1, 0 0))', 3857)) WHERE id = ?",
            [$region->id],
        );
    }
}
