<?php

namespace Tests\Feature\Geography;

use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Neighborhoods\Services\OsmPlaceImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class OsmPlacesImportTest extends TestCase
{
    use RefreshDatabase;

    private string $snapshot;

    protected function setUp(): void
    {
        parent::setUp();

        // Synthetic OSM snapshot (test fixture): a known neighbourhood, a new one, a square, one outside.
        $this->snapshot = tempnam(sys_get_temp_dir(), 'osm-places');
        file_put_contents($this->snapshot, json_encode(['fetched_at' => '2026-12-02T12:00:00Z', 'elements' => [
            ['type' => 'node', 'id' => 101, 'lat' => 11.585, 'lon' => 43.145, 'tags' => ['place' => 'quarter', 'name' => 'Cité Arhiba']],
            ['type' => 'node', 'id' => 102, 'lat' => 11.586, 'lon' => 43.146, 'tags' => ['place' => 'suburb', 'name' => 'Quartier 4 bis']],
            ['type' => 'node', 'id' => 103, 'lat' => 11.587, 'lon' => 43.147, 'tags' => ['place' => 'neighbourhood', 'name' => 'Place Lagarde']],
            ['type' => 'node', 'id' => 104, 'lat' => 11.300, 'lon' => 42.900, 'tags' => ['place' => 'suburb', 'name' => 'Lointain']],
        ]]));
    }

    protected function tearDown(): void
    {
        @unlink($this->snapshot);
        parent::tearDown();
    }

    public function test_names_are_compared_without_accents_articles_or_cite(): void
    {
        $this->assertSame('arhiba', OsmPlaceImporter::key('Cité Arhiba'));
        $this->assertSame('einguela', OsmPlaceImporter::key('Cité de Einguela'));
        $this->assertSame('plateau du marabout', OsmPlaceImporter::key('Le Plateau du Marabout'));
        $this->assertSame('ilot du heron', OsmPlaceImporter::key('Îlot du Héron'));
    }

    public function test_the_dry_run_writes_nothing(): void
    {
        $commune = District::factory()->withSquare(43.14, 11.58, 0.02)->create(['code' => 'DJ-DJ-BOULAOS']);
        Neighborhood::factory()->create(['district_id' => $commune->id, 'name' => 'Arhiba']);

        $this->artisan('geography:import-osm-places', ['--input' => $this->snapshot, '--dry-run' => true])->assertSuccessful();

        $this->assertSame(1, Neighborhood::query()->count());
        $this->assertSame(0, DB::table('neighborhoods')->whereNotNull('label_point')->count());
    }

    public function test_it_positions_known_neighbourhoods_and_creates_the_missing_ones_without_boundaries(): void
    {
        $commune = District::factory()->withSquare(43.14, 11.58, 0.02)->create(['name' => 'Boulaos', 'code' => 'DJ-DJ-BOULAOS']);
        $arhiba = Neighborhood::factory()->create(['district_id' => $commune->id, 'name' => 'Arhiba']);

        $this->artisan('geography:import-osm-places', ['--input' => $this->snapshot])->assertSuccessful();

        $this->assertEquals([43.145, 11.585], $this->labelPoint($arhiba->id));
        $created = Neighborhood::query()->where('name', 'Quartier 4 bis')->sole();
        $this->assertSame($commune->id, $created->district_id);
        $this->assertSame('DJ-DJ-BOULAOS-QUARTIER-4-BIS', $created->code);
        $this->assertSame('pending', $created->data_status->value);
        $this->assertStringContainsString('OpenStreetMap', (string) $created->source);
        $this->assertNull(DB::table('neighborhoods')->where('id', $created->id)->value('geometry'), 'Jamais de limites inventées.');
        $this->assertFalse(Neighborhood::query()->where('name', 'Place Lagarde')->exists());
        $this->assertFalse(Neighborhood::query()->where('name', 'Lointain')->exists());

        // A second run changes nothing.
        $this->artisan('geography:import-osm-places', ['--input' => $this->snapshot])->assertSuccessful();
        $this->assertSame(2, Neighborhood::query()->count());
    }

    public function test_the_api_and_the_map_expose_the_position(): void
    {
        $commune = District::factory()->withSquare(43.14, 11.58, 0.02)->create(['code' => 'DJ-DJ-BOULAOS']);
        $arhiba = Neighborhood::factory()->create(['district_id' => $commune->id, 'name' => 'Arhiba']);
        $this->artisan('geography:import-osm-places', ['--input' => $this->snapshot])->assertSuccessful();

        $this->getJson("/api/v1/neighborhoods/{$arhiba->id}")
            ->assertOk()
            ->assertJsonPath('data.has_geometry', false)
            ->assertJsonPath('data.label_point', [43.145, 11.585]);

        $feature = collect($this->getJson('/api/v1/neighborhoods/geojson')->assertOk()->json('features'))->firstWhere('id', $arhiba->id);
        $this->assertSame('Point', $feature['geometry']['type']);
        $this->assertTrue($feature['properties']['position_only']);
    }

    /**
     * @return array{0: float, 1: float}
     */
    private function labelPoint(int $id): array
    {
        $row = DB::selectOne('SELECT ST_X(label_point) AS x, ST_Y(label_point) AS y FROM neighborhoods WHERE id = ?', [$id]);

        return [(float) $row->x, (float) $row->y];
    }
}
