<?php

namespace Tests\Feature\Administration;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Districts\Models\District;
use App\Modules\Regions\Models\Region;
use App\Modules\UrbanInfrastructure\Models\Facility;
use Illuminate\Contracts\Console\Kernel as ConsoleKernel;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use LogicException;
use Tests\Concerns\GeometryFixtures;
use Tests\TestCase;

/**
 * Activity journal: creations, field-level updates, deletions and imports,
 * written in the same transaction as the change, and impossible to rewrite.
 */
class AuditLogTest extends TestCase
{
    use GeometryFixtures, RefreshDatabase;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->manager = User::factory()->cartographer()->create(['name' => 'Gestionnaire', 'email' => 'gestion@example.dj']);
        $this->actingAs($this->manager);
    }

    public function test_creation_update_and_deletion_of_a_region_are_journaled(): void
    {
        $id = $this->postJson('/api/v1/regions', ['name' => 'Tadjourah', 'code' => 'TAD', 'geometry' => $this->square()])->assertCreated()->json('data.id');
        $this->patchJson("/api/v1/regions/{$id}", ['name' => 'Tadjourah (corrigé)', 'description' => 'Note', 'geometry' => $this->square(43.15)])->assertOk();
        $this->patchJson("/api/v1/regions/{$id}", ['name' => 'Tadjourah (corrigé)'])->assertOk(); // no change: no entry
        $this->deleteJson("/api/v1/regions/{$id}")->assertNoContent();

        $entries = AuditLog::query()->where('subject_type', 'region')->where('subject_id', $id)->orderBy('id')->get();
        $this->assertSame(['created', 'updated', 'deleted'], $entries->pluck('action')->all());

        [$created, $updated, $deleted] = $entries;
        $this->assertSame($this->manager->id, $created->user_id);
        $this->assertSame('Gestionnaire <gestion@example.dj>', $created->actor_label);
        $this->assertSame('Tadjourah (TAD)', $created->subject_label);
        $this->assertSame('ajoutée', $created->changes['geometry']);
        $this->assertSame('pending', $created->changes['data_status']);

        $this->assertEquals(['old' => 'Tadjourah', 'new' => 'Tadjourah (corrigé)'], $updated->changes['name']);
        $this->assertEquals(['old' => null, 'new' => 'Note'], $updated->changes['description']);
        $this->assertSame('modifiée', $updated->changes['geometry']);
        $this->assertArrayNotHasKey('code', $updated->changes);

        $this->assertSame('Tadjourah (corrigé)', $deleted->changes['name']);
        $this->assertNotNull($deleted->ip_address);
    }

    public function test_a_refused_deletion_leaves_no_journal_entry(): void
    {
        $region = Region::factory()->create();
        District::factory()->for($region)->create();

        $this->deleteJson("/api/v1/regions/{$region->id}")->assertStatus(409);

        $this->assertDatabaseMissing('audit_logs', ['action' => 'deleted']);
    }

    public function test_facility_changes_record_moved_coordinates(): void
    {
        $facility = Facility::factory()->at(43.145, 11.589)->create(['name' => 'Dispensaire']);

        $this->patchJson("/api/v1/facilities/{$facility->id}", ['longitude' => 43.15, 'latitude' => 11.6, 'name' => 'Dispensaire'])->assertOk();

        $entry = AuditLog::query()->where('action', 'updated')->where('subject_type', 'facility')->sole();
        $this->assertEquals(['old' => 43.145, 'new' => 43.15], $entry->changes['longitude']);
        $this->assertEquals(['old' => 11.589, 'new' => 11.6], $entry->changes['latitude']);
        $this->assertArrayNotHasKey('name', $entry->changes);
    }

    public function test_an_import_through_the_api_is_journaled_with_its_report(): void
    {
        $file = UploadedFile::fake()->createWithContent('regions.geojson', json_encode([
            'type' => 'FeatureCollection',
            'features' => [['type' => 'Feature', 'properties' => ['name' => 'Importée', 'code' => 'IMP-1'], 'geometry' => $this->square()]],
        ]));

        $this->post('/api/v1/geography/region/import', ['file' => $file, 'source' => 'Jeu de test'], ['Accept' => 'application/json'])->assertCreated();

        $entry = AuditLog::query()->where('action', 'imported')->sole();
        $this->assertSame('region', $entry->subject_type);
        $this->assertSame('regions.geojson', $entry->subject_label);
        $this->assertEquals(['source' => 'Jeu de test', 'created' => 1, 'updated' => 0], $entry->changes);
    }

    public function test_console_imports_are_journaled_but_not_dry_runs(): void
    {
        Http::fake(['*' => Http::response(['elements' => [
            ['type' => 'node', 'id' => 1, 'lat' => 11.589, 'lon' => 43.145, 'tags' => ['amenity' => 'school', 'name' => 'École']],
        ]])]);
        // Laravel only re-routes the console "finished" events outside unit tests: enable it here.
        $kernel = $this->app->make(ConsoleKernel::class);
        $kernel->rerouteSymfonyCommandEvents();
        $kernel->setArtisan(null); // rebuilt with the event dispatcher, as in production

        $this->artisan('infrastructure:import-osm', ['--dry-run' => true])->assertSuccessful();
        $this->assertDatabaseMissing('audit_logs', ['action' => 'imported']);

        $this->artisan('infrastructure:import-osm')->assertSuccessful();
        $entry = AuditLog::query()->where('action', 'imported')->sole();
        $this->assertSame('command', $entry->subject_type);
        $this->assertSame('infrastructure:import-osm', $entry->subject_label);
        $this->assertSame(0, $entry->changes['exit_code']);
    }

    public function test_the_journal_cannot_be_rewritten_or_deleted(): void
    {
        $this->postJson('/api/v1/regions', ['name' => 'R', 'code' => 'R-1'])->assertCreated();
        $entry = AuditLog::query()->firstOrFail();

        $this->assertThrows(fn () => $entry->update(['action' => 'falsifié']), LogicException::class);
        $this->assertThrows(fn () => $entry->delete(), LogicException::class);
        // Raw SQL bypasses the model: the PostgreSQL trigger refuses it. Each attempt runs in a
        // savepoint, otherwise the refused statement would abort the test transaction.
        $this->assertThrows(fn () => DB::transaction(fn () => DB::table('audit_logs')->where('id', $entry->id)->update(['action' => 'falsifié'])), QueryException::class);
        $this->assertThrows(fn () => DB::transaction(fn () => DB::table('audit_logs')->where('id', $entry->id)->delete()), QueryException::class);

        $this->assertDatabaseHas('audit_logs', ['id' => $entry->id, 'action' => 'created']);
    }

    public function test_deleting_a_user_keeps_their_journal_entries(): void
    {
        $this->postJson('/api/v1/regions', ['name' => 'R', 'code' => 'R-1'])->assertCreated();

        DB::table('users')->where('id', $this->manager->id)->delete();

        $entry = AuditLog::query()->firstOrFail();
        $this->assertNull($entry->user_id);
        $this->assertSame('Gestionnaire <gestion@example.dj>', $entry->actor_label);
    }

    public function test_administrators_read_and_filter_the_journal(): void
    {
        $region = Region::factory()->create();
        $this->patchJson("/api/v1/regions/{$region->id}", ['name' => 'Renommée'])->assertOk();
        $this->postJson('/api/v1/regions', ['name' => 'Autre', 'code' => 'AUT'])->assertCreated();

        $this->actingAs(User::factory()->admin()->create())
            ->getJson("/api/v1/admin/audit-logs?subject_type=region&subject_id={$region->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.action', 'updated')
            ->assertJsonPath('data.0.actor', 'Gestionnaire <gestion@example.dj>')
            ->assertJsonPath('data.0.changes.name.new', 'Renommée');
    }
}
