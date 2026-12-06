<?php

namespace Tests\Feature\Geography;

use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\ActsAsAdministrator;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

/**
 * Districts and neighborhoods CRUD, and the region → district → neighborhood relations.
 */
class HierarchyApiTest extends TestCase
{
    use ActsAsAdministrator, GeometryFixtures, RefreshDatabase;

    public function test_a_district_requires_an_existing_region(): void
    {
        $this->postJson('/api/v1/districts', ['name' => 'Orphelin', 'code' => 'D-01'])
            ->assertJsonValidationErrors(['region_id']);

        $this->postJson('/api/v1/districts', ['name' => 'Orphelin', 'code' => 'D-01', 'region_id' => 999999])
            ->assertJsonValidationErrors(['region_id']);
    }

    public function test_it_creates_and_lists_districts_of_a_region(): void
    {
        $region = Region::factory()->create(['name' => 'Parente']);
        $other = Region::factory()->create();
        District::factory()->for($other)->create();

        $this->postJson('/api/v1/districts', [
            'name' => 'District A',
            'code' => 'D-02',
            'region_id' => $region->id,
            'geometry' => $this->square(),
        ])
            ->assertCreated()
            ->assertJsonPath('data.level', 'district')
            ->assertJsonPath('data.parent', ['id' => $region->id, 'level' => 'region', 'name' => 'Parente', 'code' => $region->code]);

        $this->getJson("/api/v1/districts?region_id={$region->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'District A');

        $this->getJson("/api/v1/regions/{$region->id}")->assertJsonPath('data.children_count', 1);
    }

    public function test_a_district_can_be_moved_to_another_region(): void
    {
        $district = District::factory()->create();
        $target = Region::factory()->create();

        $this->patchJson("/api/v1/districts/{$district->id}", ['region_id' => $target->id])
            ->assertOk()
            ->assertJsonPath('data.parent.id', $target->id);
    }

    public function test_it_creates_neighborhoods_and_lists_them_by_district(): void
    {
        $district = District::factory()->create();

        $this->postJson('/api/v1/neighborhoods', [
            'name' => 'Quartier test',
            'code' => 'Q-01',
            'district_id' => $district->id,
            'geometry' => $this->multiSquare(),
        ])
            ->assertCreated()
            ->assertJsonPath('data.level', 'neighborhood')
            ->assertJsonPath('data.parent.id', $district->id)
            ->assertJsonPath('data.children_count', null);

        $this->getJson("/api/v1/neighborhoods?district_id={$district->id}")->assertJsonCount(1, 'data');
        $this->getJson("/api/v1/districts/{$district->id}")->assertJsonPath('data.children_count', 1);
    }

    public function test_a_neighborhood_requires_an_existing_district(): void
    {
        $this->postJson('/api/v1/neighborhoods', ['name' => 'Sans district', 'code' => 'Q-02', 'district_id' => 999999])
            ->assertJsonValidationErrors(['district_id']);
    }

    public function test_deleting_a_district_with_neighborhoods_is_refused(): void
    {
        $district = District::factory()->create();
        Neighborhood::factory()->count(3)->for($district)->create();

        $this->deleteJson("/api/v1/districts/{$district->id}")
            ->assertConflict()
            ->assertJsonPath('children_count', 3);
    }

    public function test_neighborhoods_can_be_updated_and_deleted(): void
    {
        $neighborhood = Neighborhood::factory()->create();

        $this->putJson("/api/v1/neighborhoods/{$neighborhood->id}", ['name' => 'Nouveau nom', 'data_status' => 'official', 'source' => 'Relevé'])
            ->assertOk()
            ->assertJsonPath('data.data_status', 'official')
            ->assertJsonPath('data.source', 'Relevé');

        $this->deleteJson("/api/v1/neighborhoods/{$neighborhood->id}")->assertNoContent();
    }

    public function test_deleting_the_whole_hierarchy_bottom_up_is_allowed(): void
    {
        $neighborhood = Neighborhood::factory()->create();
        $district = $neighborhood->district;
        $region = $district->region;

        $this->deleteJson("/api/v1/neighborhoods/{$neighborhood->id}")->assertNoContent();
        $this->deleteJson("/api/v1/districts/{$district->id}")->assertNoContent();
        $this->deleteJson("/api/v1/regions/{$region->id}")->assertNoContent();
    }

    public function test_the_database_itself_forbids_orphaning_children(): void
    {
        $district = District::factory()->create();

        $this->expectException(QueryException::class);
        DB::table('regions')->where('id', $district->region_id)->delete();
    }
}
