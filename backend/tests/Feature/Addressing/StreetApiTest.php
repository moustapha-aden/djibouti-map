<?php

namespace Tests\Feature\Addressing;

use App\Models\User;
use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Models\Street;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StreetApiTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function line(float $lng = 43.14, float $lat = 11.58): array
    {
        return ['type' => 'LineString', 'coordinates' => [[$lng, $lat], [$lng + 0.002, $lat + 0.001]]];
    }

    public function test_streets_are_public_to_read(): void
    {
        Street::factory()->withLine()->create(['name' => 'Rue A']);
        Street::factory()->create(['name' => 'Rue B']);

        $this->getJson('/api/v1/streets')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('data.0.name', 'Rue A');
        $this->getJson('/api/v1/streets/geojson')->assertOk()->assertJsonCount(1, 'features')->assertJsonPath('features.0.geometry.type', 'MultiLineString');
    }

    public function test_a_manager_creates_a_proposed_street_with_a_line_and_it_is_journaled(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());

        $id = $this->postJson('/api/v1/streets', ['name' => 'Rue test', 'code' => 'R-TEST', 'geometry' => $this->line()])
            ->assertCreated()
            ->assertJsonPath('data.status', 'proposed')
            ->assertJsonPath('data.has_geometry', true)
            ->assertJsonPath('data.geometry.type', 'MultiLineString')
            ->json('data.id');

        $this->assertGreaterThan(200, $this->getJson("/api/v1/streets/{$id}")->json('data.length_m'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'created', 'subject_type' => 'street', 'subject_id' => $id]);
    }

    public function test_street_geometries_are_validated(): void
    {
        $this->actingAs(User::factory()->cartographer()->create());

        $this->postJson('/api/v1/streets', ['name' => 'R', 'code' => 'R-1', 'geometry' => ['type' => 'Polygon', 'coordinates' => [[[43.1, 11.5], [43.2, 11.5], [43.2, 11.6], [43.1, 11.5]]]]])
            ->assertUnprocessable()->assertJsonValidationErrors('geometry');
        $this->postJson('/api/v1/streets', ['name' => 'R', 'code' => 'R-1', 'geometry' => ['type' => 'LineString', 'coordinates' => [[2.35, 48.85], [2.36, 48.86]]]])
            ->assertUnprocessable()->assertJsonValidationErrors('geometry');
        $this->postJson('/api/v1/streets', ['name' => 'R', 'code' => 'R 1'])->assertUnprocessable()->assertJsonValidationErrors('code');
    }

    public function test_only_an_administrator_records_the_communal_validation(): void
    {
        $street = Street::factory()->create();
        $validated = Street::factory()->validated()->create();
        $this->actingAs(User::factory()->cartographer()->create());

        $this->patchJson("/api/v1/streets/{$street->id}", ['status' => 'validated', 'source' => 'Arrêté 12/2026'])
            ->assertForbidden()->assertJsonPath('message', AddressingAccess::STREET_VALIDATED_STATUS);
        $this->patchJson("/api/v1/streets/{$validated->id}", ['name' => 'Autre'])
            ->assertForbidden()->assertJsonPath('message', AddressingAccess::STREET_VALIDATED_RECORD);

        $this->actingAs(User::factory()->admin()->create());
        $this->patchJson("/api/v1/streets/{$street->id}", ['status' => 'validated'])->assertUnprocessable()->assertJsonValidationErrors('source');
        $this->patchJson("/api/v1/streets/{$street->id}", ['status' => 'validated', 'source' => 'Arrêté 12/2026'])->assertOk()->assertJsonPath('data.status', 'validated');
    }

    public function test_readers_agents_and_visitors_cannot_write_streets(): void
    {
        $this->postJson('/api/v1/streets', ['name' => 'R', 'code' => 'R-1'])->assertUnauthorized();
        foreach ([User::factory()->pilot()->create(), User::factory()->create(['email' => 'agent@example.dj'])] as $user) {
            if ($user->email === 'agent@example.dj') {
                $user->role = UserRole::Agent;
                $user->save();
            }
            $this->actingAs($user)->postJson('/api/v1/streets', ['name' => 'R', 'code' => 'R-1'])->assertForbidden();
        }
        $this->assertDatabaseCount('streets', 0);
    }

    public function test_a_street_with_addresses_cannot_be_deleted(): void
    {
        $street = Street::factory()->create();
        Address::factory()->create(['street_id' => $street->id]);
        $this->actingAs(User::factory()->cartographer()->create());

        $this->deleteJson("/api/v1/streets/{$street->id}")->assertStatus(409);
        $this->assertDatabaseHas('streets', ['id' => $street->id]);
        $this->assertSame(0, AuditLog::query()->where('action', 'deleted')->count());
    }
}
