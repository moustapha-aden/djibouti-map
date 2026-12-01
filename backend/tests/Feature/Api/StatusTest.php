<?php

namespace Tests\Feature\Api;

use Tests\TestCase;

class StatusTest extends TestCase
{
    public function test_status_endpoint_reports_api_and_database_health(): void
    {
        $response = $this->getJson('/api/v1/status');

        $response
            ->assertOk()
            ->assertJsonStructure([
                'name',
                'api_version',
                'status',
                'database' => ['connected', 'driver', 'postgis'],
                'timestamp',
            ])
            ->assertJsonPath('api_version', 'v1')
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('database.connected', true);
    }

    public function test_cors_allows_the_configured_frontend_origin(): void
    {
        config(['cors.allowed_origins' => ['http://localhost:3000']]);

        $this->getJson('/api/v1/status', ['Origin' => 'http://localhost:3000'])
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
    }

    public function test_unknown_api_routes_return_json_errors(): void
    {
        $this->get('/api/v1/does-not-exist')
            ->assertNotFound()
            ->assertJsonStructure(['message']);
    }
}
