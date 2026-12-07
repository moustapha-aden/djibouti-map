<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\ContestCore\Services\ContestDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Contest dashboard (pilots and administrators): read-only aggregates. */
class ContestDashboardController extends Controller
{
    public function __construct(private readonly ContestDashboardService $dashboard) {}

    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate(['city_id' => ['nullable', 'integer', 'min:1']]);

        return response()->json([
            'data' => $this->dashboard->summary(isset($data['city_id']) ? (int) $data['city_id'] : null),
            'meta' => ['generated_at' => now()->toIso8601String()],
        ]);
    }
}
