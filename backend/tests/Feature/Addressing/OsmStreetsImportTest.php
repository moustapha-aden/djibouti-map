<?php

namespace Tests\Feature\Addressing;

use App\Modules\Addressing\Models\Street;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class OsmStreetsImportTest extends TestCase
{
    use RefreshDatabase;

    private string $snapshot;

    protected function setUp(): void
    {
        parent::setUp();

        // Synthetic OSM snapshot (test fixture): one street cut in two touching ways, the same name
        // far away, a footway and a manually entered street.
        $way = fn (int $id, string $name, string $highway, array $points): array => [
            'type' => 'way', 'id' => $id, 'tags' => ['highway' => $highway, 'name' => $name],
            'geometry' => array_map(fn (array $p): array => ['lon' => $p[0], 'lat' => $p[1]], $points),
        ];
        $this->snapshot = tempnam(sys_get_temp_dir(), 'osm-streets');
        file_put_contents($this->snapshot, json_encode(['fetched_at' => '2026-12-02T12:00:00Z', 'elements' => [
            $way(11, 'Rue de Venise', 'residential', [[43.140, 11.590], [43.141, 11.590]]),
            $way(12, 'Rue de Venise', 'residential', [[43.141, 11.590], [43.142, 11.590]]),
            $way(13, 'Rue de Venise', 'residential', [[43.100, 11.560], [43.101, 11.560]]),
            $way(14, 'Passage piéton', 'footway', [[43.140, 11.591], [43.141, 11.591]]),
            $way(15, 'Avenue Déjà Saisie', 'primary', [[43.150, 11.580], [43.151, 11.580]]),
        ]]));
    }

    protected function tearDown(): void
    {
        @unlink($this->snapshot);
        parent::tearDown();
    }

    public function test_the_dry_run_writes_nothing(): void
    {
        $this->artisan('addressing:import-osm-streets', ['--input' => $this->snapshot, '--dry-run' => true])->assertSuccessful();

        $this->assertSame(0, Street::query()->count());
    }

    public function test_it_groups_ways_into_proposed_streets_with_their_line(): void
    {
        Street::query()->create(['name' => 'Avenue déjà saisie', 'code' => 'MAN-1', 'status' => 'proposed']);

        $this->artisan('addressing:import-osm-streets', ['--input' => $this->snapshot])->assertSuccessful();

        $venise = Street::query()->where('code', 'OSM-W11')->sole();
        $this->assertSame('Rue de Venise', $venise->name);
        $this->assertSame('proposed', $venise->status->value);
        $this->assertStringContainsString('OpenStreetMap contributors (ODbL)', (string) $venise->source);
        $this->assertGreaterThan(200, (float) DB::selectOne('SELECT ST_Length(geometry::geography) AS m FROM streets WHERE id = ?', [$venise->id])->m);
        $this->assertTrue(Street::query()->where('code', 'OSM-W13')->exists(), 'Même nom, autre endroit : une autre rue.');
        $this->assertFalse(Street::query()->where('name', 'Passage piéton')->exists());
        $this->assertSame(1, Street::query()->whereRaw("lower(name) = 'avenue déjà saisie'")->count(), 'La rue saisie à la main est conservée seule.');

        $this->artisan('addressing:import-osm-streets', ['--input' => $this->snapshot])->assertSuccessful();
        $this->assertSame(3, Street::query()->count(), 'Une seconde exécution n\'ajoute rien.');
    }
}
