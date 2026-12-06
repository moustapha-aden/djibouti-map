<?php

namespace Tests\Concerns;

use App\Models\User;

/**
 * Phase 6: writes require an account. Tests written before authentication existed
 * exercise the data rules (validation, geometry, hierarchy) as an administrator, who
 * holds every permission; role restrictions are covered by the authorization tests.
 *
 * Called automatically by Laravel (setUp + trait name) after RefreshDatabase.
 */
trait ActsAsAdministrator
{
    protected function setUpActsAsAdministrator(): void
    {
        $this->actingAs(User::factory()->admin()->create());
    }
}
