<?php

namespace Tests\Feature\Addressing;

use App\Models\User;
use App\Modules\Addressing\Models\Address;
use App\Modules\Addressing\Models\Street;
use App\Modules\Addressing\Support\AddressingAccess;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Neighborhoods\Models\Neighborhood;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Field survey workflow: an agent proposes, a manager validates or rejects.
 * Visitors only ever see validated addresses, without photo nor agent.
 */
class AddressApiTest extends TestCase
{
    use RefreshDatabase;

    private User $agent;

    private User $manager;

    private Street $street;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->agent = User::factory()->create(['name' => 'Agent Ali']);
        $this->agent->role = UserRole::Agent;
        $this->agent->save();
        $this->manager = User::factory()->cartographer()->create();
        $this->street = Street::factory()->create(['name' => 'Rue de test']);
    }

    /**
     * @return array<string, mixed>
     */
    private function survey(array $overrides = []): array
    {
        return [
            'client_uuid' => (string) Str::uuid(),
            'street_id' => $this->street->id,
            'number' => '12 bis',
            'longitude' => 43.145,
            'latitude' => 11.589,
            'accuracy_m' => 4.5,
            'notes' => 'Porte verte',
            ...$overrides,
        ];
    }

    public function test_an_agent_proposes_an_address_with_a_photo(): void
    {
        $response = $this->actingAs($this->agent)
            ->post('/api/v1/addresses', [...$this->survey(), 'photo' => UploadedFile::fake()->image('porte.jpg', 800, 600)], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'proposed')
            ->assertJsonPath('data.label', '12 bis Rue de test')
            ->assertJsonPath('data.location', ['longitude' => 43.145, 'latitude' => 11.589])
            ->assertJsonPath('data.has_photo', true)
            ->assertJsonPath('data.surveyed_by.name', 'Agent Ali');

        $address = Address::query()->findOrFail($response->json('data.id'));
        Storage::disk('local')->assertExists($address->photo_path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'created', 'subject_type' => 'address', 'subject_id' => $address->id, 'subject_label' => '12 bis Rue de test']);
    }

    public function test_a_resent_survey_is_not_duplicated(): void
    {
        $survey = $this->survey();
        $this->actingAs($this->agent)->postJson('/api/v1/addresses', $survey)->assertCreated();
        $this->actingAs($this->agent)->postJson('/api/v1/addresses', $survey)->assertOk();

        $this->assertDatabaseCount('addresses', 1);
        $this->assertSame(1, AuditLog::query()->where('action', 'created')->count());
    }

    public function test_the_survey_is_validated(): void
    {
        $this->actingAs($this->agent)->postJson('/api/v1/addresses', $this->survey(['longitude' => 2.35, 'latitude' => 48.85, 'number' => '<script>', 'client_uuid' => 'x']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['longitude', 'latitude', 'number', 'client_uuid']);
        $this->actingAs($this->agent)->post('/api/v1/addresses', [...$this->survey(), 'photo' => UploadedFile::fake()->create('virus.exe', 10)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('photo');
        $this->actingAs($this->agent)->postJson('/api/v1/addresses', [...$this->survey(), 'status' => 'validated'])->assertCreated()->assertJsonPath('data.status', 'proposed');
    }

    public function test_visitors_and_readers_cannot_propose(): void
    {
        $this->postJson('/api/v1/addresses', $this->survey())->assertUnauthorized();
        $this->actingAs(User::factory()->pilot()->create())->postJson('/api/v1/addresses', $this->survey())->assertForbidden();
        $this->assertDatabaseCount('addresses', 0);
    }

    public function test_visitors_only_see_validated_addresses_without_field_details(): void
    {
        $proposed = Address::factory()->by($this->agent)->create(['street_id' => $this->street->id]);
        $validated = Address::factory()->by($this->agent)->validated()->create(['street_id' => $this->street->id, 'notes' => 'privé']);

        $this->getJson('/api/v1/addresses')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $validated->id)
            ->assertJsonMissingPath('data.0.surveyed_by')->assertJsonMissingPath('data.0.notes')->assertJsonMissingPath('data.0.has_photo');
        $this->getJson("/api/v1/addresses/{$proposed->id}")->assertNotFound();
        $this->getJson('/api/v1/addresses/geojson')->assertOk()->assertJsonCount(1, 'features');
        $this->getJson("/api/v1/addresses/{$validated->id}/photo")->assertUnauthorized();
    }

    public function test_agents_see_validated_and_their_own_proposals_managers_see_all(): void
    {
        $other = User::factory()->create();
        $other->role = UserRole::Agent;
        $other->save();
        Address::factory()->by($this->agent)->create();
        Address::factory()->by($other)->create();
        Address::factory()->by($other)->validated()->create();

        $this->actingAs($this->agent)->getJson('/api/v1/addresses')->assertJsonCount(2, 'data');
        $this->actingAs($this->agent)->getJson('/api/v1/addresses?mine=1')->assertJsonCount(1, 'data');
        $this->actingAs($this->manager)->getJson('/api/v1/addresses?status=proposed')->assertJsonCount(2, 'data');
    }

    public function test_the_containing_neighborhood_is_deduced_from_the_position(): void
    {
        $neighborhood = Neighborhood::factory()->withSquare(43.14, 11.58, 0.02)->create(['name' => 'Quartier test']);
        $address = Address::factory()->validated()->at(43.145, 11.589)->create();

        $this->getJson("/api/v1/addresses/{$address->id}")->assertOk()->assertJsonPath('data.areas.neighborhood.id', $neighborhood->id)
            ->assertJsonPath('data.areas.neighborhood.name', 'Quartier test');
    }

    public function test_a_manager_validates_an_address_with_a_street_and_a_number(): void
    {
        $incomplete = Address::factory()->by($this->agent)->create(['street_id' => null, 'number' => null]);
        $address = Address::factory()->by($this->agent)->create(['street_id' => $this->street->id, 'number' => '7']);

        $this->actingAs($this->agent)->postJson("/api/v1/addresses/{$address->id}/validate")->assertForbidden();
        $this->actingAs($this->manager)->postJson("/api/v1/addresses/{$incomplete->id}/validate")->assertUnprocessable()->assertJsonValidationErrors(['street_id', 'number']);
        $this->actingAs($this->manager)->postJson("/api/v1/addresses/{$address->id}/validate")->assertOk()->assertJsonPath('data.status', 'validated');

        $entry = AuditLog::query()->where('action', 'validated')->sole();
        $this->assertSame($this->manager->id, $entry->user_id);
        $this->assertSame('7 Rue de test', $entry->subject_label);
    }

    public function test_a_validated_number_is_unique_in_its_street(): void
    {
        Address::factory()->validated()->create(['street_id' => $this->street->id, 'number' => '12 BIS']);
        $duplicate = Address::factory()->by($this->agent)->create(['street_id' => $this->street->id, 'number' => '12 bis']);

        $this->actingAs($this->manager)->postJson("/api/v1/addresses/{$duplicate->id}/validate")
            ->assertUnprocessable()->assertJsonPath('errors.number.0', 'Ce numéro est déjà attribué à une adresse validée de cette rue.');
        $this->assertSame('proposed', $duplicate->refresh()->status->value);
    }

    public function test_a_rejection_needs_a_reason_and_the_agent_can_resubmit(): void
    {
        $address = Address::factory()->by($this->agent)->create(['street_id' => $this->street->id]);

        $this->actingAs($this->manager)->postJson("/api/v1/addresses/{$address->id}/reject", [])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->actingAs($this->manager)->postJson("/api/v1/addresses/{$address->id}/reject", ['reason' => 'Numéro illisible sur la photo'])
            ->assertOk()->assertJsonPath('data.status', 'rejected')->assertJsonPath('data.rejection_reason', 'Numéro illisible sur la photo');

        $this->actingAs($this->agent)->patchJson("/api/v1/addresses/{$address->id}", ['number' => '14'])
            ->assertOk()->assertJsonPath('data.status', 'proposed')->assertJsonPath('data.number', '14')->assertJsonPath('data.rejection_reason', null);
        $this->assertDatabaseHas('audit_logs', ['action' => 'rejected', 'subject_id' => $address->id]);
    }

    public function test_agents_cannot_change_validated_or_other_agents_addresses(): void
    {
        $other = User::factory()->create();
        $other->role = UserRole::Agent;
        $other->save();
        $foreign = Address::factory()->by($other)->create();
        $validated = Address::factory()->by($this->agent)->validated()->create();
        $own = Address::factory()->by($this->agent)->create();

        $this->actingAs($this->agent)->patchJson("/api/v1/addresses/{$foreign->id}", ['number' => '1'])->assertForbidden()->assertJsonPath('message', AddressingAccess::ADDRESS_NOT_OWNER);
        $this->actingAs($this->agent)->patchJson("/api/v1/addresses/{$validated->id}", ['number' => '1'])->assertForbidden();
        $this->actingAs($this->agent)->deleteJson("/api/v1/addresses/{$validated->id}")->assertForbidden();
        $this->actingAs($this->agent)->deleteJson("/api/v1/addresses/{$own->id}")->assertNoContent();
        $this->actingAs($this->manager)->patchJson("/api/v1/addresses/{$validated->id}", ['notes' => 'Corrigé'])->assertOk();
    }

    public function test_photos_are_reserved_to_staff(): void
    {
        $photo = UploadedFile::fake()->image('porte.jpg');
        $id = $this->actingAs($this->agent)->post('/api/v1/addresses', [...$this->survey(), 'photo' => $photo], ['Accept' => 'application/json'])->json('data.id');
        $other = User::factory()->create();
        $other->role = UserRole::Agent;
        $other->save();

        $this->actingAs($this->agent)->get("/api/v1/addresses/{$id}/photo")->assertOk();
        $this->actingAs($this->manager)->get("/api/v1/addresses/{$id}/photo")->assertOk();
        $this->actingAs($other)->getJson("/api/v1/addresses/{$id}/photo")->assertForbidden();
        $this->actingAs(User::factory()->pilot()->create())->getJson("/api/v1/addresses/{$id}/photo")->assertForbidden();
    }

    public function test_deleting_an_address_removes_its_photo(): void
    {
        $id = $this->actingAs($this->agent)->post('/api/v1/addresses', [...$this->survey(), 'photo' => UploadedFile::fake()->image('porte.jpg')], ['Accept' => 'application/json'])->json('data.id');
        $path = Address::query()->findOrFail($id)->photo_path;

        $this->actingAs($this->manager)->deleteJson("/api/v1/addresses/{$id}")->assertNoContent();

        Storage::disk('local')->assertMissing($path);
        $this->assertDatabaseHas('audit_logs', ['action' => 'deleted', 'subject_type' => 'address', 'subject_id' => $id]);
    }
}
