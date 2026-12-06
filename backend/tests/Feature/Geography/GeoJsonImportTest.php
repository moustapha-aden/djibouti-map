<?php

namespace Tests\Feature\Geography;

use App\Modules\Regions\Models\Region;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\Concerns\ActsAsAdministrator;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

class GeoJsonImportTest extends TestCase
{
    use ActsAsAdministrator, GeometryFixtures, RefreshDatabase;

    /**
     * @param  list<array<string, mixed>>  $features
     */
    private function file(array $features): UploadedFile
    {
        return UploadedFile::fake()->createWithContent(
            'limites.geojson',
            json_encode(['type' => 'FeatureCollection', 'features' => $features], JSON_THROW_ON_ERROR),
        );
    }

    /**
     * @param  array<string, mixed>  $properties
     * @param  array<string, mixed>|null  $geometry
     * @return array<string, mixed>
     */
    private function feature(array $properties, ?array $geometry = null): array
    {
        return ['type' => 'Feature', 'properties' => $properties, 'geometry' => $geometry ?? $this->square()];
    }

    public function test_it_imports_regions_with_the_imported_status_and_source(): void
    {
        $this->post('/api/v1/geography/region/import', [
            'file' => $this->file([
                $this->feature(['NAME_1' => 'Région A', 'ID_1' => 'IMP-A']),
                $this->feature(['NAME_1' => 'Région B', 'ID_1' => 'IMP-B'], $this->square(42.5, 11.2)),
            ]),
            'source' => 'Jeu de test',
            'name_property' => 'NAME_1',
            'code_property' => 'ID_1',
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data', ['created' => 2, 'updated' => 0]);

        $this->assertDatabaseHas('regions', ['code' => 'IMP-A', 'data_status' => 'imported', 'source' => 'Jeu de test']);
        $this->getJson('/api/v1/regions/geojson')->assertJsonCount(2, 'features');
    }

    public function test_it_resolves_parents_by_code_and_updates_existing_areas(): void
    {
        $region = Region::factory()->create(['code' => 'PARENT']);
        $this->post('/api/v1/geography/district/import', [
            'file' => $this->file([$this->feature(['name' => 'District importé', 'code' => 'D-IMP', 'region_code' => 'PARENT'])]),
            'source' => 'Import 1',
        ], ['Accept' => 'application/json'])->assertCreated();

        $this->post('/api/v1/geography/district/import', [
            'file' => $this->file([$this->feature(['name' => 'District renommé', 'code' => 'D-IMP', 'region_code' => 'PARENT'])]),
            'source' => 'Import 2',
        ], ['Accept' => 'application/json'])->assertJsonPath('data', ['created' => 0, 'updated' => 1]);

        $this->assertDatabaseHas('districts', ['code' => 'D-IMP', 'name' => 'District renommé', 'region_id' => $region->id, 'source' => 'Import 2']);
    }

    public function test_an_invalid_feature_cancels_the_whole_import(): void
    {
        $this->post('/api/v1/geography/region/import', [
            'file' => $this->file([
                $this->feature(['name' => 'Valide', 'code' => 'OK-1']),
                $this->feature(['name' => 'Invalide', 'code' => 'KO-1'], $this->bowTie()),
                $this->feature(['name' => '', 'code' => 'KO-2']),
            ]),
            'source' => 'Test',
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['features.1', 'features.2']);

        $this->assertDatabaseCount('regions', 0);
    }

    public function test_unknown_parents_and_duplicate_codes_are_reported(): void
    {
        $this->post('/api/v1/geography/district/import', [
            'file' => $this->file([
                $this->feature(['name' => 'A', 'code' => 'DUP', 'region_code' => 'INCONNU']),
                $this->feature(['name' => 'B', 'code' => 'DUP', 'region_code' => 'INCONNU']),
            ]),
            'source' => 'Test',
        ], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['features.0' => 'Parent introuvable', 'features.1' => 'en double']);
    }

    public function test_official_areas_are_never_overwritten_by_an_import(): void
    {
        Region::factory()->create(['code' => 'OFF-1', 'data_status' => 'official', 'source' => 'Officiel']);

        $this->post('/api/v1/geography/region/import', [
            'file' => $this->file([$this->feature(['name' => 'Écrasement', 'code' => 'OFF-1'])]),
            'source' => 'Test',
        ], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['features.0' => 'donnée officielle']);

        $this->assertDatabaseHas('regions', ['code' => 'OFF-1', 'data_status' => 'official']);
    }

    public function test_the_source_and_a_feature_collection_are_required(): void
    {
        $this->post('/api/v1/geography/region/import', ['file' => $this->file([])], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['source']);

        $notGeoJson = UploadedFile::fake()->createWithContent('x.json', '{"type":"Feature"}');
        $this->post('/api/v1/geography/region/import', ['file' => $notGeoJson, 'source' => 'Test'], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors(['file' => 'FeatureCollection']);
    }

    public function test_unknown_levels_return_404(): void
    {
        $this->post('/api/v1/geography/country/import', ['source' => 'Test'], ['Accept' => 'application/json'])->assertNotFound();
    }

    public function test_the_artisan_command_imports_a_file(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'geo').'.geojson';
        file_put_contents($path, json_encode([
            'type' => 'FeatureCollection',
            'features' => [$this->feature(['name' => 'Via CLI', 'code' => 'CLI-1'])],
        ]));

        $this->artisan('geography:import', ['level' => 'region', 'path' => $path, '--source' => 'CLI'])
            ->expectsOutputToContain('1 créé(s)')
            ->assertSuccessful();

        $this->artisan('geography:import', ['level' => 'region', 'path' => $path])
            ->expectsOutputToContain('--source est obligatoire')
            ->assertExitCode(2);

        unlink($path);
        $this->assertDatabaseHas('regions', ['code' => 'CLI-1', 'source' => 'CLI']);
    }
}
