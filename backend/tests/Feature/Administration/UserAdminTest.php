<?php

namespace Tests\Feature\Administration;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\Users\Enums\Permission;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class UserAdminTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->admin()->create(['name' => 'Admin']);
        $this->actingAs($this->admin);
    }

    public function test_it_lists_and_filters_users(): void
    {
        User::factory()->cartographer()->create(['name' => 'Gestionnaire Ali']);
        User::factory()->pilot()->count(2)->create();

        $this->getJson('/api/v1/admin/users')->assertOk()->assertJsonCount(4, 'data');
        $this->getJson('/api/v1/admin/users?role=cartographer')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Gestionnaire Ali');
        $this->getJson('/api/v1/admin/users?q=ali')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_an_administrator_promotes_a_reader_and_the_change_is_journaled(): void
    {
        $user = User::factory()->pilot()->create();

        $this->patchJson("/api/v1/admin/users/{$user->id}", ['role' => 'cartographer'])
            ->assertOk()
            ->assertJsonPath('data.role', 'cartographer')
            ->assertJsonPath('data.permissions.manage_geography', true);

        $entry = AuditLog::query()->where('action', 'role_changed')->sole();
        $this->assertSame($this->admin->id, $entry->user_id);
        $this->assertSame($user->id, $entry->subject_id);
        $this->assertEquals(['old' => 'pilot', 'new' => 'cartographer'], $entry->changes['role']);
    }

    public function test_deactivation_closes_the_sessions_of_the_account(): void
    {
        config(['session.driver' => 'database']);
        $user = User::factory()->cartographer()->create();
        DB::table('sessions')->insert(['id' => 'session-test', 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);

        $this->patchJson("/api/v1/admin/users/{$user->id}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);

        $this->assertDatabaseMissing('sessions', ['user_id' => $user->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user_deactivated', 'subject_id' => $user->id]);
        $this->assertFalse($user->refresh()->hasPermission(Permission::ManageGeography));
    }

    public function test_an_administrator_cannot_demote_or_deactivate_themself(): void
    {
        $this->patchJson("/api/v1/admin/users/{$this->admin->id}", ['role' => 'pilot'])->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->patchJson("/api/v1/admin/users/{$this->admin->id}", ['is_active' => false])->assertUnprocessable()->assertJsonValidationErrors('is_active');

        $this->assertSame('admin', $this->admin->refresh()->role->value);
        $this->assertTrue($this->admin->is_active);
    }

    public function test_an_administrator_creates_an_account_with_its_role(): void
    {
        $this->postJson('/api/v1/admin/users', [
            'name' => 'Agent Hassan', 'email' => ' Hassan@Example.DJ ', 'role' => 'agent',
            'password' => 'initial2026x', 'password_confirmation' => 'initial2026x',
        ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'hassan@example.dj')
            ->assertJsonPath('data.role', 'agent')
            ->assertJsonPath('data.role_label', 'Agent de terrain')
            ->assertJsonPath('data.permissions.collect_addresses', true)
            ->assertJsonPath('data.permissions.validate_addresses', false)
            ->assertJsonMissingPath('data.password');

        $created = User::query()->where('email', 'hassan@example.dj')->sole();
        $this->assertTrue(Hash::check('initial2026x', $created->password));
        $this->assertDatabaseHas('audit_logs', ['action' => 'user_created', 'subject_id' => $created->id, 'user_id' => $this->admin->id]);
        $this->assertAuthenticatedAs($this->admin); // the administrator stays signed in as themself
    }

    public function test_account_creation_is_validated_and_reserved_to_administrators(): void
    {
        $this->postJson('/api/v1/admin/users', ['name' => '', 'email' => 'pas-un-email', 'role' => 'roi', 'password' => 'court'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'role', 'password']);

        $this->actingAs(User::factory()->cartographer()->create())
            ->postJson('/api/v1/admin/users', ['name' => 'X', 'email' => 'x@example.dj', 'role' => 'admin', 'password' => 'motdepasse2026', 'password_confirmation' => 'motdepasse2026'])
            ->assertForbidden();
        $this->assertDatabaseMissing('users', ['email' => 'x@example.dj']);
    }

    public function test_unknown_roles_are_rejected(): void
    {
        $user = User::factory()->create();

        $this->patchJson("/api/v1/admin/users/{$user->id}", ['role' => 'superadmin'])->assertUnprocessable()->assertJsonValidationErrors('role');
    }
}
