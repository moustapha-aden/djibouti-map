<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\Administration\Models\AuditLog;
use App\Modules\ContestCore\Services\Sms\DisabledSmsSender;
use App\Modules\ContestCore\Services\Sms\SmsSender;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ContestSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_public_configuration_has_the_defaults_and_flags_the_sms_simulation(): void
    {
        $this->getJson('/api/v1/contest/config')
            ->assertOk()
            ->assertExactJson(['data' => [
                'sms_simulated' => true,
                'gps_tolerance_m' => 30,
                'max_photos_per_participant' => 10,
                'judging_open' => false,
                'max_team_members' => 5,
                'majority_age' => 18,
                'rules_version' => 'provisoire',
            ]]);
    }

    public function test_the_simulation_flag_is_off_with_a_real_driver(): void
    {
        $this->app->instance(SmsSender::class, new DisabledSmsSender);

        $this->getJson('/api/v1/contest/config')->assertOk()->assertJsonPath('data.sms_simulated', false);
    }

    public function test_an_administrator_reads_and_changes_the_settings_and_the_change_is_journaled(): void
    {
        $admin = User::factory()->admin()->create();
        $this->actingAs($admin);

        $this->getJson('/api/v1/contest/settings')
            ->assertOk()
            ->assertJsonPath('data.gps_tolerance_m', 30)
            ->assertJsonPath('data.rules_version', null);

        $this->patchJson('/api/v1/contest/settings', ['gps_tolerance_m' => 50, 'judging_open' => true, 'rules_version' => '2027-v1'])
            ->assertOk()
            ->assertJsonPath('data.gps_tolerance_m', 50)
            ->assertJsonPath('data.judging_open', true)
            ->assertJsonPath('data.rules_version', '2027-v1')
            ->assertJsonPath('data.max_photos_per_participant', 10);

        $this->getJson('/api/v1/contest/config')->assertJsonPath('data.gps_tolerance_m', 50)->assertJsonPath('data.judging_open', true);

        $entry = AuditLog::query()->where('action', 'contest_settings_updated')->sole();
        $this->assertSame($admin->id, $entry->user_id);
        $this->assertEquals(['old' => 30, 'new' => 50], $entry->changes['gps_tolerance_m']);
        $this->assertEquals(['old' => false, 'new' => true], $entry->changes['judging_open']);
        $this->assertArrayNotHasKey('max_photos_per_participant', $entry->changes);
    }

    public function test_an_unchanged_value_writes_no_journal_entry(): void
    {
        $this->actingAs(User::factory()->admin()->create());

        $this->patchJson('/api/v1/contest/settings', ['gps_tolerance_m' => 30])->assertOk();

        $this->assertDatabaseCount('contest_settings', 0);
        $this->assertDatabaseMissing('audit_logs', ['action' => 'contest_settings_updated']);
    }

    public function test_invalid_values_are_refused(): void
    {
        $this->actingAs(User::factory()->admin()->create());

        $this->patchJson('/api/v1/contest/settings', ['gps_tolerance_m' => -5, 'max_photos_per_participant' => 0, 'judging_open' => 'peut-être'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['gps_tolerance_m', 'max_photos_per_participant', 'judging_open']);

        $this->assertDatabaseCount('contest_settings', 0);
    }

    public function test_only_administrators_manage_the_settings(): void
    {
        $this->getJson('/api/v1/contest/settings')->assertUnauthorized();
        $this->patchJson('/api/v1/contest/settings', ['gps_tolerance_m' => 50])->assertUnauthorized();

        foreach ([UserRole::Cartographer, UserRole::Agent, UserRole::Juror, UserRole::Moderator, UserRole::Pilot, UserRole::Referent] as $role) {
            $this->actingAs(User::factory()->role($role)->create());
            $this->getJson('/api/v1/contest/settings')->assertForbidden();
            $this->patchJson('/api/v1/contest/settings', ['gps_tolerance_m' => 50])->assertForbidden();
        }

        $this->actingAs(User::factory()->participant()->create());
        $this->patchJson('/api/v1/contest/settings', ['gps_tolerance_m' => 50])->assertForbidden();

        $this->assertDatabaseCount('contest_settings', 0);
    }
}
