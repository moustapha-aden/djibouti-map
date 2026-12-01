<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\SystemStatusService;
use Illuminate\Http\JsonResponse;

class StatusController extends Controller
{
    public function __invoke(SystemStatusService $systemStatus): JsonResponse
    {
        $database = $systemStatus->databaseStatus();

        return response()->json([
            'name' => config('app.name'),
            'api_version' => 'v1',
            'status' => $database['connected'] ? 'ok' : 'degraded',
            'database' => $database,
            'timestamp' => now()->toIso8601String(),
        ]);
    }
}
