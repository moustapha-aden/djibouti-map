<?php

namespace Tests\Feature\Infrastructure;

use App\Modules\UrbanInfrastructure\Models\Facility;
use App\Modules\UrbanInfrastructure\Services\OsmDuplicateDetector;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Duplicate rule: only "point + outline, same category, same normalised name, < 50 m"
 * is merged (the outline is kept). Every other look-alike is kept and flagged.
 */
class OsmDeduplicationTest extends TestCase
{
    use RefreshDatabase;

    /** ~1 m in latitude degrees. */
    private const METER = 1 / 111_195;

    /**
     * @param  array<string, string>  $tags
     * @return array<string, mixed>
     */
    private function node(int $id, float $metersNorth, array $tags): array
    {
        return ['type' => 'node', 'id' => $id, 'lat' => 11.6 + $metersNorth * self::METER, 'lon' => 43.15, 'tags' => $tags];
    }

    /**
     * @param  array<string, string>  $tags
     * @return array<string, mixed>
     */
    private function outline(string $type, int $id, float $metersNorth, array $tags): array
    {
        return ['type' => $type, 'id' => $id, 'center' => ['lat' => 11.6 + $metersNorth * self::METER, 'lon' => 43.15], 'tags' => $tags];
    }

    /**
     * @param  list<array<string, mixed>>  $elements
     */
    private function import(array $elements): void
    {
        Http::fake(['*' => Http::response(['elements' => $elements])]);
        $this->artisan('infrastructure:import-osm')->assertSuccessful();
    }

    public function test_a_point_and_an_outline_of_the_same_place_are_merged_keeping_the_outline(): void
    {
        $school = ['amenity' => 'school', 'name' => 'Collège Barwako'];
        $this->import([$this->node(1, 0, $school), $this->outline('way', 2, 19, $school)]);

        $this->assertDatabaseCount('facilities', 1);
        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:way/2']);
        $this->assertDatabaseMissing('facilities', ['external_ref' => 'osm:node/1']);
    }

    public function test_a_relation_counts_as_an_outline(): void
    {
        $office = ['office' => 'government', 'name' => 'Ministère test'];
        $this->import([$this->node(1, 0, $office), $this->outline('relation', 3, 10, $office)]);

        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:relation/3']);
        $this->assertDatabaseMissing('facilities', ['external_ref' => 'osm:node/1']);
    }

    public function test_names_are_compared_after_normalisation(): void
    {
        $this->import([
            $this->node(1, 0, ['amenity' => 'place_of_worship', 'name' => 'Mosquée  Al Haji']),
            $this->outline('way', 2, 5, ['amenity' => 'place_of_worship', 'name' => ' mosquée al haji ']),
        ]);

        $this->assertDatabaseCount('facilities', 1);
        $this->assertDatabaseHas('facilities', ['external_ref' => 'osm:way/2']);
    }

    public function test_two_points_are_never_merged_but_flagged(): void
    {
        $terminal = ['amenity' => 'ferry_terminal', 'name' => 'Djibouti'];
        $this->import([$this->node(1, 0, $terminal), $this->node(2, 23, $terminal)]);

        $this->assertDatabaseCount('facilities', 2);
        foreach (Facility::all() as $facility) {
            $this->assertStringContainsString('à vérifier', $facility->metadata['review']);
            $this->assertStringContainsString('deux points', $facility->metadata['review']);
        }
    }

    public function test_two_outlines_are_never_merged_but_flagged(): void
    {
        $police = ['amenity' => 'police', 'name' => '5e Arrondissement'];
        $this->import([$this->outline('way', 1, 0, $police), $this->outline('way', 2, 36, $police)]);

        $this->assertDatabaseCount('facilities', 2);
        $this->assertStringContainsString('osm:way/2', Facility::query()->where('external_ref', 'osm:way/1')->value('metadata')['review']);
    }

    public function test_an_outline_and_a_relation_are_never_merged_but_flagged(): void
    {
        $igad = ['office' => 'government', 'name' => 'IGAD Secretariat'];
        $this->import([$this->outline('way', 1, 0, $igad), $this->outline('relation', 2, 33, $igad)]);

        $this->assertDatabaseCount('facilities', 2);
        $this->assertStringContainsString('deux contours', Facility::query()->where('external_ref', 'osm:relation/2')->value('metadata')['review']);
    }

    public function test_a_point_and_an_outline_beyond_50_m_are_kept_and_flagged(): void
    {
        $school = ['amenity' => 'school', 'name' => 'École test'];
        $this->import([$this->node(1, 0, $school), $this->outline('way', 2, 80, $school)]);

        $this->assertDatabaseCount('facilities', 2);
        $this->assertStringContainsString('à plus de 50 m', Facility::query()->where('external_ref', 'osm:node/1')->value('metadata')['review']);
    }

    public function test_different_names_categories_or_unnamed_features_are_not_duplicates(): void
    {
        $this->import([
            $this->node(1, 0, ['amenity' => 'school', 'name' => 'École A']),
            $this->outline('way', 2, 5, ['amenity' => 'school', 'name' => 'École B']),
            $this->outline('way', 3, 5, ['amenity' => 'clinic', 'name' => 'École A']), // other category
            $this->node(4, 2, ['amenity' => 'place_of_worship']), // unnamed
            $this->outline('way', 5, 4, ['amenity' => 'place_of_worship']), // unnamed
        ]);

        $this->assertDatabaseCount('facilities', 5);
        $this->assertSame(0, Facility::all()->filter(fn (Facility $facility) => isset($facility->metadata['review']))->count());
    }

    public function test_the_report_lists_removed_and_ambiguous_cases(): void
    {
        $school = ['amenity' => 'school', 'name' => 'Collège Barwako'];
        $terminal = ['amenity' => 'ferry_terminal', 'name' => 'Djibouti'];
        Http::fake(['*' => Http::response(['elements' => [
            $this->node(1, 0, $school), $this->outline('way', 2, 19, $school),
            $this->node(3, 500, $terminal), $this->node(4, 523, $terminal),
        ]])]);

        $this->artisan('infrastructure:import-osm', ['--dry-run' => true])
            ->expectsOutputToContain('1 doublon(s) supprimé(s) → 3 équipements')
            ->expectsTable(['Nom', 'Supprimé (point)', 'Conservé (contour)', 'Distance'], [['Collège Barwako', 'osm:node/1', 'osm:way/2', '19 m']])
            ->expectsTable(['Nom', 'Identifiants OSM', 'Distance', 'Motif'], [['Djibouti', 'osm:node/3 ↔ osm:node/4', '23 m', 'deux points']])
            ->assertSuccessful();

        $this->assertDatabaseCount('facilities', 0);
    }

    public function test_distance_and_name_normalisation_helpers(): void
    {
        $a = ['longitude' => 43.15, 'latitude' => 11.6];
        $b = ['longitude' => 43.15, 'latitude' => 11.6 + 50 * self::METER];

        $this->assertEqualsWithDelta(50, OsmDuplicateDetector::distanceMeters($a, $b), 0.5);
        $this->assertSame('mosquée al haji', OsmDuplicateDetector::normalizeName("  Mosquée\tAl  HAJI "));
        $this->assertNull(OsmDuplicateDetector::normalizeName('   '));
    }
}
