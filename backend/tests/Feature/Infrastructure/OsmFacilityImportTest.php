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

    private function fakeOverpass(?array $elements = null): void
    {
        Http::fake(['*' => Http::response(['elements' => $elements ?? $this->elements()])]);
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
            ->expectsOutputToContain('Simulation (rien n\'a été écrit) : 3 créé(s)')
            ->assertSuccessful();

        $this->assertDatabaseCount('facilities', 0);
    }

    public function test_it_imports_mapped_features_with_full_traceability(): void
    {
        $this->fakeOverpass();

        $this->artisan('infrastructure:import-osm')
            ->expectsOutputToContain('Import terminé : 3 créé(s), 0 mis à jour, 0 protégé(s)')
            ->expectsOutputToContain('© OpenStreetMap contributors')
            ->assertSuccessful();

        $hospital = Facility::query()->where('external_ref', 'osm:node/1')->firstOrFail();
        $this->assertSame('Hôpital test', $hospital->name);
        $this->assertSame('health', $hospital->category->value);
        $this->assertSame('imported', $hospital->data_status->value);
        $this->assertStringStartsWith('OpenStreetMap contributors (ODbL)', $hospital->source);
        $this->assertSame('+253 1', $hospital->metadata['phone']);
        // Traceability: OSM type and id, original name, import and snapshot dates
        $this->assertSame('node', $hospital->metadata['osm_type']);
        $this->assertSame('1', $hospital->metadata['osm_id']);
        $this->assertSame('Hospital test', $hospital->metadata['osm_name']);
        $this->assertSame(now()->toDateString(), $hospital->metadata['imported_at']);
        $this->assertArrayHasKey('osm_snapshot', $hospital->metadata);

        $school = Facility::query()->where('external_ref', 'osm:way/2')->firstOrFail();
        $this->assertNull($school->name); // unnamed in the source: never invented
        $this->assertArrayNotHasKey('osm_name', $school->metadata);
        $this->assertSame('3 Rue test', $school->address);

        $this->assertDatabaseMissing('facilities', ['external_ref' => 'osm:node/3']); // unmapped
        $this->assertDatabaseMissing('facilities', ['external_ref' => 'osm:node/4']); // outside Djibouti
        $this->assertDatabaseMissing('facilities', ['data_status' => 'official']); // never official
    }

    public function test_reimport_is_idempotent_and_never_overwrites_official_or_manual_data(): void
    {
        $this->fakeOverpass();
        $this->artisan('infrastructure:import-osm')->assertSuccessful();

        Facility::query()->where('external_ref', 'osm:node/1')->update(['name' => 'Validé', 'data_status' => 'official', 'source' => 'Ministère']);
        Facility::query()->where('external_ref', 'osm:way/2')->update(['name' => 'Corrigé à la main', 'data_status' => 'pending']);

        $this->artisan('infrastructure:import-osm')
            ->expectsOutputToContain('0 créé(s), 1 mis à jour, 2 protégé(s)')
            ->assertSuccessful();

        $this->assertDatabaseCount('facilities', 3);
        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:node/1', 'name' => 'Validé', 'data_status' => 'official']);
        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:way/2', 'name' => 'Corrigé à la main']);
    }

    public function test_a_saved_snapshot_is_reimported_without_calling_overpass(): void
    {
        $this->fakeOverpass();
        $snapshot = tempnam(sys_get_temp_dir(), 'osm').'.json';

        $this->artisan('infrastructure:import-osm', ['--dry-run' => true, '--save' => $snapshot])->assertSuccessful();
        Http::assertSentCount(1);
        $this->assertFileExists($snapshot);

        Http::fake(['*' => Http::response('must not be called', 500)]);
        $this->artisan('infrastructure:import-osm', ['--input' => $snapshot])
            ->expectsOutputToContain('aucun appel à Overpass')
            ->expectsOutputToContain('Import terminé : 3 créé(s)')
            ->assertSuccessful();
        Http::assertNothingSent();

        unlink($snapshot);
    }

    public function test_the_csv_lists_every_retained_facility_with_its_osm_identifiers(): void
    {
        $this->fakeOverpass();
        $csv = tempnam(sys_get_temp_dir(), 'osm').'.csv';

        $this->artisan('infrastructure:import-osm', ['--dry-run' => true, '--csv' => $csv])->assertSuccessful();

        $lines = array_values(array_filter(explode("\n", (string) file_get_contents($csv))));
        $this->assertCount(4, $lines); // header + 3 facilities
        $this->assertStringContainsString('osm_type;osm_id;identifiant', $lines[0]);
        $this->assertStringContainsString('node;1;osm:node/1;Santé;hospital;"Hôpital test";"Hospital test"', $lines[1]);
        $this->assertDatabaseCount('facilities', 0);

        unlink($csv);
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
