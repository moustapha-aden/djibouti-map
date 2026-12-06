<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestSchool;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use App\Modules\UrbanInfrastructure\Enums\FacilityCategory;
use App\Modules\UrbanInfrastructure\Models\Facility;
use App\Modules\Users\Enums\UserRole;
use Database\Seeders\ContestCitiesSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class ContestReferenceDataTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_seeder_creates_one_closed_city_per_region_and_is_idempotent(): void
    {
        Region::factory()->create(['name' => 'Djibouti']);
        Region::factory()->create(['name' => 'Arta']);

        $this->seed(ContestCitiesSeeder::class);
        $this->seed(ContestCitiesSeeder::class);

        $this->assertDatabaseCount('contest_cities', 2);
        $this->assertDatabaseHas('contest_cities', ['display_name' => 'Djibouti-ville', 'registration_open' => false]);
        $this->assertDatabaseHas('contest_cities', ['display_name' => 'Arta']);
    }

    public function test_cities_are_public_with_their_published_sectors_and_communes(): void
    {
        $city = ContestCity::factory()->create(['display_name' => 'Ville test']);
        District::factory()->count(2)->create(['region_id' => $city->region_id]);
        Sector::factory()->create(['city_id' => $city->id]);
        Sector::factory()->published()->create(['city_id' => $city->id]);

        $this->getJson('/api/v1/contest/cities')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Ville test')
            ->assertJsonPath('data.0.communes_count', 2)
            ->assertJsonPath('data.0.published_sectors_count', 1)
            ->assertJsonMissingPath('data.0.sectors_count');
        $this->getJson("/api/v1/contest/cities/{$city->id}/communes")->assertOk()->assertJsonCount(2, 'data');

        $this->actingAs(User::factory()->cartographer()->create())
            ->getJson('/api/v1/contest/cities')
            ->assertJsonPath('data.0.sectors_count', 2);
    }

    public function test_an_administrator_opens_registrations_and_the_change_is_journaled(): void
    {
        $city = ContestCity::factory()->create();

        $this->actingAs(User::factory()->cartographer()->create())
            ->patchJson("/api/v1/contest/cities/{$city->id}", ['registration_open' => true])
            ->assertForbidden();

        $this->actingAs(User::factory()->admin()->create())
            ->patchJson("/api/v1/contest/cities/{$city->id}", ['registration_open' => true])
            ->assertOk()
            ->assertJsonPath('data.registration_open', true);

        $this->assertTrue($city->refresh()->registration_open);
        $this->assertDatabaseHas('audit_logs', ['action' => 'updated', 'subject_type' => 'contest_city', 'subject_id' => $city->id]);
    }

    public function test_an_administrator_manages_schools(): void
    {
        $city = ContestCity::factory()->create();
        $commune = District::factory()->create(['region_id' => $city->region_id]);
        $this->actingAs(User::factory()->admin()->create());

        $id = $this->postJson('/api/v1/contest/schools', ['name' => 'Lycée test', 'city_id' => $city->id, 'district_id' => $commune->id])
            ->assertCreated()
            ->assertJsonPath('data.district.id', $commune->id)
            ->assertJsonPath('data.location', null)
            ->json('data.id');

        $this->postJson('/api/v1/contest/schools', ['name' => 'LYCÉE TEST', 'city_id' => $city->id])->assertUnprocessable();
        $this->postJson('/api/v1/contest/schools', ['name' => 'lycée test', 'city_id' => $city->id])->assertUnprocessable()->assertJsonValidationErrors(['name' => 'déjà ce nom']);
        $this->postJson('/api/v1/contest/schools', ['name' => 'Collège test', 'city_id' => $city->id, 'district_id' => District::factory()->create()->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('district_id');

        $this->patchJson("/api/v1/contest/schools/{$id}", ['name' => 'Lycée test renommé'])->assertOk()->assertJsonPath('data.name', 'Lycée test renommé');
        $this->getJson("/api/v1/contest/schools?city_id={$city->id}&q=renommé")->assertOk()->assertJsonCount(1, 'data');
        $this->deleteJson("/api/v1/contest/schools/{$id}")->assertNoContent();

        $this->assertDatabaseHas('audit_logs', ['action' => 'created', 'subject_type' => 'contest_school']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'deleted', 'subject_type' => 'contest_school']);
    }

    public function test_a_school_can_come_from_an_osm_education_facility_of_the_map(): void
    {
        $region = Region::factory()->withSquare(43.10, 11.50, 0.10)->create();
        $city = ContestCity::factory()->create(['region_id' => $region->id]);
        $school = Facility::factory()->at(43.12, 11.52)->create(['name' => 'École OSM test']);
        Facility::factory()->at(43.13, 11.53)->create(['name' => 'Autre école OSM']);
        Facility::factory()->at(43.14, 11.54)->create(['name' => null]);
        Facility::factory()->at(43.15, 11.55)->create(['name' => 'Mosquée test', 'category' => FacilityCategory::Worship]);
        Facility::factory()->at(42.50, 11.20)->create(['name' => 'École hors région']);
        $this->actingAs(User::factory()->admin()->create());

        $this->getJson("/api/v1/contest/cities/{$city->id}/osm-schools")->assertOk()->assertJsonCount(2, 'data');

        $this->postJson('/api/v1/contest/schools', ['city_id' => $city->id, 'facility_id' => $school->id])
            ->assertCreated()
            ->assertJsonPath('data.name', 'École OSM test')
            ->assertJsonPath('data.facility_id', $school->id)
            ->assertJsonPath('data.location.longitude', 43.12);

        $this->getJson("/api/v1/contest/cities/{$city->id}/osm-schools")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Autre école OSM');
        $this->postJson('/api/v1/contest/schools', ['city_id' => $city->id, 'facility_id' => $school->id])->assertUnprocessable()->assertJsonValidationErrors('facility_id');
    }

    public function test_the_school_list_is_imported_from_a_csv_all_or_nothing(): void
    {
        $djibouti = ContestCity::factory()->create(['display_name' => 'Djibouti-ville']);
        District::factory()->create(['region_id' => $djibouti->region_id, 'name' => 'Balbala']);
        $arta = ContestCity::factory()->create(['display_name' => 'Arta']);
        ContestSchool::factory()->create(['city_id' => $arta->id, 'name' => 'École d\'Arta']);
        $this->actingAs(User::factory()->admin()->create());

        $invalid = "nom;ville;commune\nLycée A;Djibouti-ville;Balbala\n;Arta;\nCollège B;Paris;\nCollège C;Arta;Inconnue\n";
        $this->post('/api/v1/contest/schools/import', ['file' => UploadedFile::fake()->createWithContent('liste.csv', $invalid), 'source' => 'Liste test'], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonCount(3, 'lines')
            ->assertJsonPath('lines.0.line', 3)
            ->assertJsonPath('lines.1.message', 'Ville inconnue : « Paris ».')
            ->assertJsonPath('errors.file.1', 'Ligne 4 : Ville inconnue : « Paris ».');
        $this->assertDatabaseCount('contest_schools', 1);

        $valid = "\xEF\xBB\xBFVille;Nom;Commune\ndjibouti ville;Lycée A;BALBALA\nArta;École d’Arta;\nArta;Collège B;\n";
        $this->post('/api/v1/contest/schools/import', ['file' => UploadedFile::fake()->createWithContent('liste.csv', $valid), 'source' => 'Liste test'], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.created', 2)
            ->assertJsonPath('data.skipped', 1);

        $this->assertDatabaseCount('contest_schools', 3);
        $this->assertDatabaseHas('contest_schools', ['name' => 'Lycée A', 'city_id' => $djibouti->id, 'source' => 'Liste test']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'imported', 'subject_type' => 'contest_school']);
    }

    public function test_only_administrators_manage_the_reference_data(): void
    {
        $city = ContestCity::factory()->create();

        foreach ([UserRole::Cartographer, UserRole::Pilot, UserRole::Moderator] as $role) {
            $this->actingAs(User::factory()->role($role)->create());
            $this->postJson('/api/v1/contest/schools', ['name' => 'École', 'city_id' => $city->id])->assertForbidden();
            $this->getJson("/api/v1/contest/cities/{$city->id}/osm-schools")->assertForbidden();
        }

        $this->assertDatabaseCount('contest_schools', 0);
    }
}
