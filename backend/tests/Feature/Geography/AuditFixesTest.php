<?php

namespace Tests\Feature\Geography;

use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use App\Support\DatabaseSafety;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\Concerns\ActsAsAdministrator;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

/**
 * Corrections from the phase 1–4 audit.
 */
class AuditFixesTest extends TestCase
{
    use ActsAsAdministrator, GeometryFixtures, RefreshDatabase;

    // ---- 1. Database safety --------------------------------------------------

    public function test_only_test_and_e2e_databases_are_disposable(): void
    {
        $this->assertTrue(DatabaseSafety::isDisposable('djibouti_map_test'));
        $this->assertTrue(DatabaseSafety::isDisposable('djibouti_map_e2e'));
        $this->assertFalse(DatabaseSafety::isDisposable('djibouti_map'));
        $this->assertFalse(DatabaseSafety::isDisposable('djibouti_map_test_backup'));
    }

    public function test_destructive_commands_are_prohibited_on_the_real_database(): void
    {
        $this->assertTrue(DatabaseSafety::shouldProhibitDestructiveCommands('djibouti_map', false));
        $this->assertFalse(DatabaseSafety::shouldProhibitDestructiveCommands('djibouti_map', true));
        $this->assertFalse(DatabaseSafety::shouldProhibitDestructiveCommands('djibouti_map_e2e', false));
    }

    public function test_the_test_suite_refuses_to_run_on_a_non_test_database(): void
    {
        DatabaseSafety::assertTestingDatabase(); // current connection: djibouti_map_test

        config(['database.connections.pgsql.database' => 'djibouti_map']);
        try {
            $this->expectException(RuntimeException::class);
            $this->expectExceptionMessage('Tests refusés');
            DatabaseSafety::assertTestingDatabase();
        } finally {
            config(['database.connections.pgsql.database' => 'djibouti_map_test']);
        }
    }

    // ---- 2. Rate limiting --------------------------------------------------

    public function test_writes_are_rate_limited(): void
    {
        for ($attempt = 1; $attempt <= 30; $attempt++) {
            $this->postJson('/api/v1/regions', [])->assertUnprocessable();
        }

        $this->postJson('/api/v1/regions', [])->assertTooManyRequests();
        $this->getJson('/api/v1/regions')->assertOk(); // reads keep their own, larger quota
    }

    public function test_imports_are_rate_limited(): void
    {
        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $this->postJson('/api/v1/geography/region/import', [])->assertUnprocessable();
        }

        $this->postJson('/api/v1/geography/region/import', [])->assertTooManyRequests();
    }

    // ---- 3. Z coordinates ----------------------------------------------------

    public function test_a_polygon_with_z_coordinates_is_stored_in_2d(): void
    {
        $withZ = [
            'type' => 'Polygon',
            'coordinates' => [[[43.10, 11.50, 12.5], [43.11, 11.50, 13], [43.11, 11.51, 14], [43.10, 11.51, 12], [43.10, 11.50, 12.5]]],
        ];

        $id = $this->postJson('/api/v1/regions', ['name' => 'Altitude', 'code' => 'Z-1', 'geometry' => $withZ])
            ->assertCreated()
            ->assertJsonCount(2, 'data.geometry.coordinates.0.0.0')
            ->json('data.id');

        $this->assertSame(2, DB::selectOne('SELECT ST_NDims(geometry) AS dims FROM regions WHERE id = ?', [$id])->dims);
    }

    // ---- 5. Spatial consistency with the parent ----------------------------------

    public function test_parent_coverage_reports_how_much_of_a_district_lies_inside_its_region(): void
    {
        $region = Region::factory()->withSquare(43.0, 11.5, 0.1)->create();
        $inside = District::factory()->for($region)->withSquare(43.02, 11.52, 0.02)->create();
        $halfOutside = District::factory()->for($region)->withSquare(43.09, 11.52, 0.02)->create();
        $withoutGeometry = District::factory()->for($region)->create();

        $this->assertEqualsWithDelta(1.0, $this->getJson("/api/v1/districts/{$inside->id}")->json('data.parent_coverage'), 0.001);
        $this->assertEqualsWithDelta(0.5, $this->getJson("/api/v1/districts/{$halfOutside->id}")->json('data.parent_coverage'), 0.01);
        $this->getJson("/api/v1/districts/{$withoutGeometry->id}")->assertJsonPath('data.parent_coverage', null);
        $this->getJson("/api/v1/regions/{$region->id}")->assertJsonMissingPath('data.parent_coverage');
    }

    // ---- 6. Input hardening --------------------------------------------------

    public function test_malformed_coordinates_get_an_explicit_message(): void
    {
        $this->postJson('/api/v1/regions', [
            'name' => 'Mal formée',
            'code' => 'BAD-1',
            'geometry' => ['type' => 'Polygon', 'coordinates' => [[['a', 'b'], [43.1, 11.5], [43.2, 11.6], ['a', 'b']]]],
        ])->assertJsonValidationErrors(['geometry' => 'Coordonnées mal formées']);
    }

    public function test_like_wildcards_in_search_terms_are_matched_literally(): void
    {
        Region::factory()->create(['name' => 'Arta']);
        Region::factory()->create(['name' => 'Taux 100% test']);

        $this->getJson('/api/v1/regions?q=%')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Taux 100% test');
        $this->getJson('/api/v1/regions?q=_')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/geography/search?q=a_t')->assertJsonCount(0, 'data');
    }
}
