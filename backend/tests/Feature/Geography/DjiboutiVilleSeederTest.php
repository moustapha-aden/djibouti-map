<?php

namespace Tests\Feature\Geography;

use App\Modules\Districts\Models\District;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Regions\Models\Region;
use Database\Seeders\DjiboutiVilleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DjiboutiVilleSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_adds_the_three_communes_and_their_neighborhoods_without_boundaries(): void
    {
        $region = Region::factory()->create(['code' => 'DJ-DJ', 'name' => 'Djibouti']);

        $this->seed(DjiboutiVilleSeeder::class);

        $this->assertSame(['Balbala', 'Boulaos', 'Ras-Dika'], District::query()->where('region_id', $region->id)->orderBy('name')->pluck('name')->all());
        $this->assertSame(51, Neighborhood::query()->count());
        $this->assertSame(0, Neighborhood::query()->whereNotNull('geometry')->count(), 'Aucune limite inventée.');
        $this->assertSame(0, District::query()->whereNotNull('geometry')->count());
        $this->assertSame(0, Neighborhood::query()->where('data_status', '!=', 'pending')->count());

        $caadi = Neighborhood::query()->where('name', 'Balbala Caadi')->sole();
        $this->assertSame('DJ-DJ-BALBALA-BALBALA-CAADI', $caadi->code);
        $this->assertSame('Balbala', District::query()->find($caadi->district_id)->name);
        $this->assertStringContainsString('Eega', $caadi->description);
        $this->assertDatabaseHas('audit_logs', ['action' => 'created', 'subject_type' => 'neighborhood', 'subject_id' => $caadi->id]);
    }

    public function test_it_is_idempotent(): void
    {
        Region::factory()->create(['code' => 'DJ-DJ']);

        $this->seed(DjiboutiVilleSeeder::class);
        $this->seed(DjiboutiVilleSeeder::class);

        $this->assertSame(3, District::query()->count());
        $this->assertSame(51, Neighborhood::query()->count());
    }

    public function test_it_needs_the_djibouti_region(): void
    {
        $this->seed(DjiboutiVilleSeeder::class);

        $this->assertDatabaseCount('districts', 0);
        $this->assertDatabaseCount('neighborhoods', 0);
    }
}
