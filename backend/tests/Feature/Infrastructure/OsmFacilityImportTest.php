<?php

namespace Tests\Feature\Infrastructure;

use App\Modules\UrbanInfrastructure\Models\Facility;
use App\Modules\UrbanInfrastructure\Services\OsmTagMapper;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * OpenStreetMap import with a faked Overpass response (no network access in tests).
 */
class OsmFacilityImportTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Synthetic Overpass elements (test fixture, not real OSM features).
     *
     * @return list<array<string, mixed>>
     */
    private function elements(): array
    {
        return [
            ['type' => 'node', 'id' => 1, 'lat' => 11.589, 'lon' => 43.145, 'tags' => ['amenity' => 'hospital', 'name' => 'Hospital test', 'name:fr' => 'Hôpital test', 'phone' => '+253 1']],
            ['type' => 'way', 'id' => 2, 'center' => ['lat' => 11.6, 'lon' => 43.15], 'tags' => ['amenity' => 'school', 'addr:street' => 'Rue test', 'addr:housenumber' => '3']],
            ['type' => 'node', 'id' => 3, 'lat' => 11.59, 'lon' => 43.14, 'tags' => ['shop' => 'bakery', 'name' => 'Non reconnu']],
            ['type' => 'node', 'id' => 4, 'lat' => 48.85, 'lon' => 2.35, 'tags' => ['amenity' => 'police', 'name' => 'Hors Djibouti']],
            ['type' => 'relation', 'id' => 5, 'center' => ['lat' => 11.55, 'lon' => 43.16], 'tags' => ['aeroway' => 'aerodrome', 'name' => 'Aéroport test']],
        ];
    }

    private function fakeOverpass(): void
    {
        Http::fake(['*' => Http::response(['elements' => $this->elements()])]);
    }

    public function test_tags_are_mapped_by_explicit_rules_only(): void
    {
        $mapper = new OsmTagMapper;

        $this->assertSame('education', $mapper->map(['amenity' => 'school'])['category']->value);
        $this->assertSame('health', $mapper->map(['healthcare' => 'laboratory'])['category']->value);
        $this->assertSame('transport', $mapper->map(['aeroway' => 'aerodrome'])['category']->value);
        $this->assertNull($mapper->map(['shop' => 'bakery']));
        $this->assertNull($mapper->map([]));
        $this->assertStringContainsString('area["ISO3166-1"="DJ"]', OsmTagMapper::overpassQuery());
    }

    public function test_dry_run_reports_without_writing(): void
    {
        $this->fakeOverpass();

        $this->artisan('infrastructure:import-osm', ['--dry-run' => true])
            ->expectsOutputToContain('Simulation (rien n\'a été écrit) : 3 créée(s)')
            ->assertSuccessful();

        $this->assertDatabaseCount('facilities', 0);
    }

    public function test_it_imports_mapped_features_with_source_and_metadata(): void
    {
        $this->fakeOverpass();

        $this->artisan('infrastructure:import-osm')
            ->expectsOutputToContain('Import terminé : 3 créée(s), 0 mise(s) à jour, 0 protégée(s)')
            ->expectsOutputToContain('© OpenStreetMap contributors')
            ->assertSuccessful();

        $hospital = Facility::query()->where('external_ref', 'osm:node/1')->firstOrFail();
        $this->assertSame('Hôpital test', $hospital->name);
        $this->assertSame('health', $hospital->category->value);
        $this->assertSame('imported', $hospital->data_status->value);
        $this->assertStringStartsWith('OpenStreetMap contributors (ODbL)', $hospital->source);
        $this->assertSame(['phone' => '+253 1'], $hospital->metadata);

        $school = Facility::query()->where('external_ref', 'osm:way/2')->firstOrFail();
        $this->assertNull($school->name); // unnamed in the source: never invented
        $this->assertSame('3 Rue test', $school->address);

        $this->assertDatabaseMissing('facilities', ['external_ref' => 'osm:node/3']); // unmapped
        $this->assertDatabaseMissing('facilities', ['external_ref' => 'osm:node/4']); // outside Djibouti
    }

    public function test_reimport_is_idempotent_and_never_overwrites_official_or_manual_data(): void
    {
        $this->fakeOverpass();
        $this->artisan('infrastructure:import-osm')->assertSuccessful();

        Facility::query()->where('external_ref', 'osm:node/1')->update(['name' => 'Validé', 'data_status' => 'official', 'source' => 'Ministère']);
        Facility::query()->where('external_ref', 'osm:way/2')->update(['name' => 'Corrigé à la main', 'data_status' => 'pending']);

        $this->artisan('infrastructure:import-osm')
            ->expectsOutputToContain('0 créée(s), 1 mise(s) à jour, 2 protégée(s)')
            ->assertSuccessful();

        $this->assertDatabaseCount('facilities', 3);
        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:node/1', 'name' => 'Validé', 'data_status' => 'official']);
        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:way/2', 'name' => 'Corrigé à la main']);
    }

    public function test_unreachable_overpass_servers_fail_cleanly(): void
    {
        Http::fake(['*' => Http::response('Gateway Timeout', 504)]);

        $this->artisan('infrastructure:import-osm', ['--endpoint' => ['https://overpass.example.test/api/interpreter']])
            ->expectsOutputToContain('Aucun serveur Overpass n\'a répondu')
            ->assertFailed();

        $this->assertDatabaseCount('facilities', 0);
    }
}
