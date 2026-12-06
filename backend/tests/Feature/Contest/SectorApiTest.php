<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\Districts\Models\District;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

class SectorApiTest extends TestCase
{
    use GeometryFixtures;
    use RefreshDatabase;

    private ContestCity $city;

    private District $commune;

    protected function setUp(): void
    {
        parent::setUp();
        $this->city = ContestCity::factory()->create();
        $this->commune = District::factory()->create(['region_id' => $this->city->region_id, 'name' => 'Boulaos test']);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return [
            'code' => 'dji-bls-09',
            'name' => 'Boulaos nord',
            'city_id' => $this->city->id,
            'district_id' => $this->commune->id,
            'capacity' => 4,
            'geometry' => $this->square(43.14, 11.58, 0.005),
            ...$overrides,
        ];
    }

    public function test_a_cartographer_draws_a_sector_which_starts_as_a_draft_with_version_one(): void
    {
        $cartographer = User::factory()->cartographer()->create();
        $this->actingAs($cartographer);

        $response = $this->postJson('/api/v1/contest/sectors', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.code', 'DJI-BLS-09')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.status_label', 'Brouillon')
            ->assertJsonPath('data.version', 1)
            ->assertJsonPath('data.district.name', 'Boulaos test')
            ->assertJsonPath('data.geometry.type', 'Polygon');

        $this->assertGreaterThan(250_000, $response->json('data.area_m2'));
        $this->assertDatabaseCount('contest_sector_versions', 1);
        $entry = AuditLog::query()->where('action', 'created')->where('subject_type', 'contest_sector')->sole();
        $this->assertSame($cartographer->id, $entry->user_id);
        $this->assertSame('ajoutée', $entry->changes['geometry']);
    }

    public function test_invalid_sectors_are_refused(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());
        $otherCommune = District::factory()->create();

        $cases = [
            'code' => ['code' => 'DJI BLS 09'],
            'geometry' => ['geometry' => $this->bowTie()],
        ];
        foreach ($cases as $field => $overrides) {
            $this->postJson('/api/v1/contest/sectors', $this->payload($overrides))->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        $this->postJson('/api/v1/contest/sectors', $this->payload(['geometry' => $this->multiSquare()]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['geometry' => 'un seul polygone']);
        $this->postJson('/api/v1/contest/sectors', $this->payload(['geometry' => $this->square(2.35, 48.85)]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['geometry' => 'emprise de Djibouti']);
        $this->postJson('/api/v1/contest/sectors', $this->payload(['district_id' => $otherCommune->id]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['district_id' => 'n\'appartient pas']);
        $this->postJson('/api/v1/contest/sectors', $this->payload(['capacity' => 0]))->assertUnprocessable()->assertJsonValidationErrors('capacity');

        $this->postJson('/api/v1/contest/sectors', $this->payload())->assertCreated();
        $this->postJson('/api/v1/contest/sectors', $this->payload())->assertUnprocessable()->assertJsonValidationErrors(['code' => 'déjà utilisé']);

        $this->assertDatabaseCount('contest_sectors', 1);
    }

    public function test_each_new_outline_creates_a_version_but_an_identical_one_does_not(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());
        $id = $this->postJson('/api/v1/contest/sectors', $this->payload())->json('data.id');

        $this->patchJson("/api/v1/contest/sectors/{$id}", ['name' => 'Boulaos nord-est'])->assertOk()->assertJsonPath('data.version', 1);
        $this->patchJson("/api/v1/contest/sectors/{$id}", ['geometry' => $this->square(43.14, 11.58, 0.005)])->assertOk()->assertJsonPath('data.version', 1);
        $this->patchJson("/api/v1/contest/sectors/{$id}", ['geometry' => $this->square(43.14, 11.58, 0.006)])->assertOk()->assertJsonPath('data.version', 2);

        $this->getJson("/api/v1/contest/sectors/{$id}/versions")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.version', 2)
            ->assertJsonPath('data.1.version', 1);
        $this->assertDatabaseHas('audit_logs', ['action' => 'updated', 'subject_type' => 'contest_sector', 'subject_id' => $id]);
    }

    public function test_a_sector_moves_one_step_at_a_time(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());
        $id = $this->postJson('/api/v1/contest/sectors', $this->payload())->json('data.id');

        $this->postJson("/api/v1/contest/sectors/{$id}/status", ['status' => 'published'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status' => 'une étape à la fois']);
        $this->postJson("/api/v1/contest/sectors/{$id}/status", ['status' => 'pending_commune'])->assertOk()->assertJsonPath('data.status_label', 'En attente de la commune');
        $this->postJson("/api/v1/contest/sectors/{$id}/status", ['status' => 'published'])->assertOk()->assertJsonPath('data.status', 'published');
        $this->postJson("/api/v1/contest/sectors/{$id}/status", ['status' => 'pending_commune'])->assertOk();

        $this->assertSame(3, AuditLog::query()->where('subject_type', 'contest_sector')->where('action', 'updated')->count());
    }

    public function test_only_published_sectors_are_visible_to_the_public(): void
    {
        $draft = Sector::factory()->create(['city_id' => $this->city->id]);
        $published = Sector::factory()->published()->square(43.15, 11.59)->create(['city_id' => $this->city->id]);

        $this->getJson("/api/v1/contest/sectors?city_id={$this->city->id}")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $published->id);
        $this->getJson("/api/v1/contest/sectors/{$draft->id}")->assertNotFound();
        $this->getJson("/api/v1/contest/sectors/{$published->id}")->assertOk()->assertJsonPath('data.geometry.type', 'Polygon');
        $this->getJson('/api/v1/contest/sectors/geojson')->assertOk()->assertJsonCount(1, 'features');

        $this->actingAs(User::factory()->participant()->create(), 'sanctum');
        $this->getJson('/api/v1/contest/sectors')->assertOk()->assertJsonCount(1, 'data');

        $this->actingAs(User::factory()->pilot()->create(), 'sanctum');
        $this->getJson('/api/v1/contest/sectors')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson("/api/v1/contest/sectors/{$draft->id}")->assertOk();
    }

    public function test_deleting_a_sector_removes_its_versions_and_is_journaled(): void
    {
        $this->actingAs(User::factory()->role(UserRole::Admin)->create());
        $id = $this->postJson('/api/v1/contest/sectors', $this->payload())->json('data.id');

        $this->deleteJson("/api/v1/contest/sectors/{$id}")->assertNoContent();

        $this->assertDatabaseCount('contest_sectors', 0);
        $this->assertDatabaseCount('contest_sector_versions', 0);
        $this->assertDatabaseHas('audit_logs', ['action' => 'deleted', 'subject_type' => 'contest_sector', 'subject_id' => $id]);
    }

    public function test_only_cartographers_and_administrators_draw_sectors(): void
    {
        $sector = Sector::factory()->create(['city_id' => $this->city->id]);

        $this->postJson('/api/v1/contest/sectors', $this->payload())->assertUnauthorized();

        foreach ([UserRole::Agent, UserRole::Pilot, UserRole::Juror, UserRole::Moderator, UserRole::Referent] as $role) {
            $this->actingAs(User::factory()->role($role)->create());
            $this->postJson('/api/v1/contest/sectors', $this->payload())->assertForbidden();
            $this->patchJson("/api/v1/contest/sectors/{$sector->id}", ['name' => 'Piraté'])->assertForbidden();
            $this->deleteJson("/api/v1/contest/sectors/{$sector->id}")->assertForbidden();
        }

        $this->assertDatabaseCount('contest_sectors', 1);
        $this->assertSame($sector->name, DB::table('contest_sectors')->value('name'));
    }
}
