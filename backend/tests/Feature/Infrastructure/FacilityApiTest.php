<?php

namespace Tests\Feature\Infrastructure;

use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\ActsAsAdministrator;
use Tests\TestCase;

class FacilityApiTest extends TestCase
{
    use ActsAsAdministrator, RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return [
            'name' => 'École test',
            'category' => 'education',
            'subcategory' => 'school',
            'longitude' => 43.145,
            'latitude' => 11.589,
            ...$overrides,
        ];
    }

    public function test_it_creates_a_facility_as_a_wgs84_point(): void
    {
        $id = $this->postJson('/api/v1/facilities', $this->payload(['metadata' => ['phone' => '+253 21 00 00 00']]))
            ->assertCreated()
            ->assertJsonPath('data.category', 'education')
            ->assertJsonPath('data.location', ['longitude' => 43.145, 'latitude' => 11.589])
            ->assertJsonPath('data.data_status', 'pending')
            ->assertJsonPath('data.metadata.phone', '+253 21 00 00 00')
            ->json('data.id');

        $point = DB::selectOne('SELECT GeometryType(location) AS type, ST_SRID(location) AS srid FROM facilities WHERE id = ?', [$id]);
        $this->assertSame('POINT', $point->type);
        $this->assertSame(4326, $point->srid);
    }

    public function test_validation_rejects_unknown_categories_and_coordinates_outside_djibouti(): void
    {
        $this->postJson('/api/v1/facilities', $this->payload(['category' => 'casino']))->assertJsonValidationErrors(['category']);
        // Paris
        $this->postJson('/api/v1/facilities', $this->payload(['longitude' => 2.35, 'latitude' => 48.85]))
            ->assertJsonValidationErrors(['longitude', 'latitude']);
        // Swapped latitude / longitude
        $this->postJson('/api/v1/facilities', $this->payload(['longitude' => 11.589, 'latitude' => 43.145]))
            ->assertJsonValidationErrors(['longitude' => 'ordre longitude/latitude']);
        $this->postJson('/api/v1/facilities', [])->assertJsonValidationErrors(['name', 'category', 'longitude', 'latitude']);
        $this->postJson('/api/v1/facilities', $this->payload(['data_status' => 'official']))->assertJsonValidationErrors(['source']);
    }

    public function test_it_updates_moves_and_deletes_a_facility(): void
    {
        $facility = Facility::factory()->create();

        $this->patchJson("/api/v1/facilities/{$facility->id}", ['name' => 'Renommé', 'category' => 'health'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renommé')
            ->assertJsonPath('data.category', 'health');

        $this->patchJson("/api/v1/facilities/{$facility->id}", ['longitude' => 42.88])
            ->assertJsonValidationErrors(['latitude']);

        $this->patchJson("/api/v1/facilities/{$facility->id}", ['longitude' => 42.885, 'latitude' => 11.785])
            ->assertJsonPath('data.location', ['longitude' => 42.885, 'latitude' => 11.785]);

        $this->deleteJson("/api/v1/facilities/{$facility->id}")->assertNoContent();
        $this->assertDatabaseMissing('facilities', ['id' => $facility->id]);
    }

    public function test_the_containing_administrative_areas_are_computed_by_postgis(): void
    {
        $region = Region::factory()->withSquare(43.0, 11.5, 0.2)->create(['name' => 'Région test']);
        $district = District::factory()->for($region)->withSquare(43.1, 11.55, 0.1)->create(['name' => 'District test']);
        Neighborhood::factory()->for($district)->withSquare(43.14, 11.58, 0.02)->create(['name' => 'Quartier test']);

        $inside = Facility::factory()->at(43.145, 11.589)->create();
        $regionOnly = Facility::factory()->at(43.02, 11.52)->create();
        $outside = Facility::factory()->at(42.5, 11.2)->create();

        $this->getJson("/api/v1/facilities/{$inside->id}")
            ->assertJsonPath('data.areas.region.name', 'Région test')
            ->assertJsonPath('data.areas.district.name', 'District test')
            ->assertJsonPath('data.areas.neighborhood.name', 'Quartier test');
        $this->getJson("/api/v1/facilities/{$regionOnly->id}")
            ->assertJsonPath('data.areas.region.name', 'Région test')
            ->assertJsonPath('data.areas.district', null);
        $this->getJson("/api/v1/facilities/{$outside->id}")->assertJsonPath('data.areas', ['region' => null, 'district' => null, 'neighborhood' => null]);

        // The attachment follows the boundaries: no stale foreign key
        $this->getJson("/api/v1/facilities?region_id={$region->id}")->assertJsonCount(2, 'data');
        $this->getJson("/api/v1/facilities?district_id={$district->id}")->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $inside->id);
    }

    public function test_it_filters_by_category_text_and_bbox_and_paginates(): void
    {
        Facility::factory()->at(43.145, 11.589)->create(['name' => 'Hôpital Peltier test', 'category' => 'health', 'subcategory' => 'hospital']);
        Facility::factory()->at(42.885, 11.785)->create(['name' => 'École Tadjourah test']);
        Facility::factory()->count(3)->at(43.15, 11.6)->create(['category' => 'worship', 'subcategory' => 'place_of_worship']);

        $this->getJson('/api/v1/facilities?category[]=health')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/facilities?category[]=health&category[]=education')->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/facilities?q=peltier')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/facilities?bbox=43.1,11.55,43.2,11.65')->assertJsonCount(4, 'data');
        $this->getJson('/api/v1/facilities?bbox=43.2,11.55,43.1,11.65')->assertJsonValidationErrors(['bbox']);
        $this->getJson('/api/v1/facilities?per_page=2')->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 5);
        $this->getJson('/api/v1/facilities?category[]=casino')->assertJsonValidationErrors(['category.0']);
    }

    public function test_geojson_and_summary(): void
    {
        $facility = Facility::factory()->at(43.145, 11.589)->create(['category' => 'health', 'subcategory' => 'hospital']);
        Facility::factory()->create(['category' => 'education', 'data_status' => 'imported', 'source' => 'Test']);

        $this->get('/api/v1/facilities/geojson?category[]=health')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/geo+json')
            ->assertJsonCount(1, 'features')
            ->assertJsonPath('features.0.geometry', ['type' => 'Point', 'coordinates' => [43.145, 11.589]])
            ->assertJsonPath('features.0.properties.id', $facility->id)
            ->assertJsonPath('features.0.properties.category', 'health');

        $this->getJson('/api/v1/facilities/summary')
            ->assertJsonPath('data.total', 2)
            ->assertJsonPath('data.by_category.health', 1)
            ->assertJsonPath('data.by_category.education', 1)
            ->assertJsonPath('data.by_category.transport', 0)
            ->assertJsonPath('data.by_status.imported', 1);
    }

    public function test_the_location_column_has_a_spatial_index_and_constraints(): void
    {
        $this->assertNotNull(DB::selectOne("SELECT 1 FROM pg_indexes WHERE tablename = 'facilities' AND indexdef ILIKE '%USING gist (location)%'"));
        $column = DB::selectOne("SELECT type, srid FROM geometry_columns WHERE f_table_name = 'facilities'");
        $this->assertSame('POINT', $column->type);
        $this->assertSame(4326, $column->srid);

        $this->expectException(QueryException::class);
        DB::table('facilities')->insert(['name' => 'X', 'category' => 'casino', 'data_status' => 'pending', 'location' => DB::raw('ST_SetSRID(ST_MakePoint(43.1, 11.5), 4326)')]);
    }
}
