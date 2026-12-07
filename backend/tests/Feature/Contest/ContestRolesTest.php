<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\Users\Enums\Permission;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Gate;
use Tests\TestCase;

class ContestRolesTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_administrator_can_do_everything_except_scoring_and_taking_part(): void
    {
        $admin = User::factory()->admin()->create();

        foreach (Permission::cases() as $permission) {
            $this->assertSame(
                ! in_array($permission, [Permission::ContestJudge, Permission::ContestParticipate], true),
                Gate::forUser($admin)->allows($permission->value),
                "Administrateur / {$permission->value}",
            );
        }
    }

    public function test_each_role_holds_exactly_its_permissions(): void
    {
        $expected = [
            'agent' => [Permission::CollectAddresses],
            'cartographer' => [Permission::ManageGeography, Permission::CollectAddresses, Permission::ValidateAddresses, Permission::ContestMap],
            'pilot' => [Permission::ContestMonitor],
            'participant' => [Permission::ContestParticipate],
            'referent' => [Permission::ContestRefer],
            'moderator' => [Permission::ContestModerate],
            'juror' => [Permission::ContestJudge],
        ];

        foreach ($expected as $role => $permissions) {
            $user = $role === 'participant'
                ? User::factory()->participant()->create()
                : User::factory()->role(UserRole::from($role))->create();

            foreach (Permission::cases() as $permission) {
                $this->assertSame(in_array($permission, $permissions, true), Gate::forUser($user)->allows($permission->value), "{$role} / {$permission->value}");
            }
        }
    }

    public function test_the_former_manager_and_viewer_roles_no_longer_exist(): void
    {
        $this->assertNull(UserRole::tryFrom('manager'));
        $this->assertNull(UserRole::tryFrom('viewer'));
        $this->assertCount(8, UserRole::cases());
    }

    public function test_a_deactivated_juror_cannot_score(): void
    {
        $juror = User::factory()->role(UserRole::Juror)->inactive()->create();

        $this->assertFalse(Gate::forUser($juror)->allows('contest-judge'));
    }

    public function test_the_current_user_exposes_contest_permissions_and_phone(): void
    {
        $participant = User::factory()->participant()->create(['name' => 'Hodan']);

        $this->actingAs($participant)->getJson('/api/v1/auth/user')
            ->assertOk()
            ->assertJsonPath('data.role', 'participant')
            ->assertJsonPath('data.role_label', 'Participant')
            ->assertJsonPath('data.email', null)
            ->assertJsonPath('data.phone', $participant->phone)
            ->assertJsonPath('data.permissions.contest_participate', true)
            ->assertJsonPath('data.permissions.contest_judge', false)
            ->assertJsonPath('data.permissions.manage_geography', false)
            ->assertJsonMissingPath('data.password');
    }
}
