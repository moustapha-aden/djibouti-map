<?php

namespace Tests\Feature\Contest;

use App\Models\User;
use App\Modules\ContestCore\Models\ContestCity;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestTerritory\Models\Sector;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TeamAndReservationTest extends TestCase
{
    use RefreshDatabase;

    private ContestCity $city;

    protected function setUp(): void
    {
        parent::setUp();
        $this->city = ContestCity::factory()->open()->create();
    }

    private function participant(array $attributes = [], bool $minor = false): ContestParticipant
    {
        $factory = ContestParticipant::factory();

        return ($minor ? $factory->minor() : $factory)->create(['city_id' => $this->city->id, ...$attributes]);
    }

    private function as(ContestParticipant $participant): static
    {
        return $this->actingAs($participant->user, 'sanctum');
    }

    public function test_a_team_is_created_and_joined_with_its_code(): void
    {
        $creator = $this->participant();
        $friend = $this->participant();

        $code = $this->as($creator)->postJson('/api/v1/contest/teams', ['name' => 'Les Goumarré'])
            ->assertOk()
            ->assertJsonPath('data.team.name', 'Les Goumarré')
            ->assertJsonPath('data.team.max_members', 5)
            ->json('data.team.invite_code');
        $this->assertMatchesRegularExpression('/^[A-Z2-9]{6}$/', $code);

        $this->as($friend)->postJson('/api/v1/contest/teams/join', ['invite_code' => strtolower($code)])
            ->assertOk()
            ->assertJsonCount(2, 'data.team.members')
            ->assertJsonPath('data.team.members.1.is_me', true);

        $this->postJson('/api/v1/contest/teams', ['name' => 'Autre'])->assertUnprocessable()->assertJsonValidationErrors(['team' => 'déjà']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'team_joined', 'subject_type' => 'contest_team']);
    }

    public function test_joining_is_refused_for_an_unknown_code_another_city_or_a_full_team(): void
    {
        $creator = $this->participant();
        $code = $this->as($creator)->postJson('/api/v1/contest/teams', ['name' => 'Pleine'])->json('data.team.invite_code');

        $this->as($this->participant())->postJson('/api/v1/contest/teams/join', ['invite_code' => 'ZZZZZZ'])->assertUnprocessable()->assertJsonValidationErrors(['invite_code' => 'Aucune']);

        $elsewhere = ContestParticipant::factory()->create();
        $this->as($elsewhere)->postJson('/api/v1/contest/teams/join', ['invite_code' => $code])->assertUnprocessable()->assertJsonValidationErrors(['invite_code' => 'autre ville']);

        for ($i = 0; $i < 4; $i++) {
            $this->as($this->participant())->postJson('/api/v1/contest/teams/join', ['invite_code' => $code])->assertOk();
        }
        $this->as($this->participant())->postJson('/api/v1/contest/teams/join', ['invite_code' => $code])->assertUnprocessable()->assertJsonValidationErrors(['invite_code' => 'complète']);
    }

    public function test_reservation_respects_the_capacity_and_a_group_takes_one_place(): void
    {
        $sector = Sector::factory()->published()->create(['city_id' => $this->city->id, 'capacity' => 1]);
        $first = $this->participant();
        $second = $this->participant();

        $this->as($first)->getJson('/api/v1/contest/reservation/sectors')
            ->assertOk()
            ->assertJsonCount(1, 'features')
            ->assertJsonPath('features.0.properties.remaining', 1);

        $this->as($first)->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])
            ->assertOk()
            ->assertJsonPath('data.reservation.sector.code', $sector->code)
            ->assertJsonPath('data.reservation.by_team', false);

        $this->as($second)->getJson('/api/v1/contest/reservation/sectors')->assertJsonPath('features.0.properties.remaining', 0);
        $this->as($second)->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])->assertConflict();

        $this->as($first)->deleteJson('/api/v1/contest/reservation')->assertNoContent();
        $this->as($second)->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'reservation_cancelled']);
    }

    public function test_a_team_shares_its_reservation_and_joining_cancels_ones_own(): void
    {
        $teamSector = Sector::factory()->published()->create(['city_id' => $this->city->id]);
        $ownSector = Sector::factory()->published()->square(43.2, 11.6)->create(['city_id' => $this->city->id]);
        $creator = $this->participant();
        $friend = $this->participant();

        $this->as($creator)->putJson('/api/v1/contest/reservation', ['sector_id' => $teamSector->id])->assertOk();
        // The creator's reservation becomes the team's.
        $code = $this->as($creator)->postJson('/api/v1/contest/teams', ['name' => 'Équipe'])
            ->assertJsonPath('data.reservation.by_team', true)
            ->json('data.team.invite_code');

        $this->as($friend)->putJson('/api/v1/contest/reservation', ['sector_id' => $ownSector->id])->assertOk();
        $this->as($friend)->postJson('/api/v1/contest/teams/join', ['invite_code' => $code])
            ->assertOk()
            ->assertJsonPath('data.reservation.sector.id', $teamSector->id)
            ->assertJsonPath('data.reservation.by_team', true);

        $this->assertDatabaseCount('contest_reservations', 1);
    }

    public function test_the_last_member_leaving_dissolves_the_team_and_frees_the_sector(): void
    {
        $sector = Sector::factory()->published()->create(['city_id' => $this->city->id]);
        $creator = $this->participant();
        $this->as($creator)->postJson('/api/v1/contest/teams', ['name' => 'Solo']);
        $this->as($creator)->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])->assertOk();

        $this->as($creator)->postJson('/api/v1/contest/teams/leave')->assertOk()->assertJsonPath('data.team', null)->assertJsonPath('data.reservation', null);

        $this->assertDatabaseCount('contest_reservations', 0);
        $this->assertNotNull(ContestTeam::query()->value('dissolved_at'));
    }

    public function test_reservation_is_refused_while_the_parental_consent_is_pending_or_outside_the_city(): void
    {
        $sector = Sector::factory()->published()->create(['city_id' => $this->city->id]);
        $draft = Sector::factory()->square(43.2, 11.6)->create(['city_id' => $this->city->id]);
        $elsewhere = Sector::factory()->published()->square(43.3, 11.7)->create();

        $this->as($this->participant(minor: true))->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])
            ->assertForbidden()
            ->assertJsonPath('message', fn (string $message) => str_contains($message, 'autorisation parentale'));

        $adult = $this->participant();
        $this->as($adult)->putJson('/api/v1/contest/reservation', ['sector_id' => $draft->id])->assertUnprocessable()->assertJsonValidationErrors('sector_id');
        $this->as($adult)->putJson('/api/v1/contest/reservation', ['sector_id' => $elsewhere->id])->assertUnprocessable()->assertJsonValidationErrors('sector_id');

        $this->city->update(['registration_open' => false]);
        $this->as($adult)->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])->assertConflict();

        $this->assertDatabaseCount('contest_reservations', 0);
    }

    public function test_a_reserved_sector_cannot_be_deleted(): void
    {
        $sector = Sector::factory()->published()->create(['city_id' => $this->city->id]);
        $this->as($this->participant())->putJson('/api/v1/contest/reservation', ['sector_id' => $sector->id])->assertOk();

        $this->actingAs(User::factory()->cartographer()->create(), 'sanctum')
            ->deleteJson("/api/v1/contest/sectors/{$sector->id}")
            ->assertConflict();
    }
}
