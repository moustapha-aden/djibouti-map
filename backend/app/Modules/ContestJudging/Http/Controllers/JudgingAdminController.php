<?php

namespace App\Modules\ContestJudging\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestCore\Enums\ContestSettingKey;
use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestJudging\Services\JudgingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Administrators: progress of each juror, opening and closing of judging. Closing goes through
 * the settings (journaled) and is refused while a photo lacks scores (question Q10).
 */
class JudgingAdminController extends Controller
{
    public function __construct(
        private readonly JudgingService $judging,
        private readonly ContestSettings $settings,
    ) {}

    public function progress(): JsonResponse
    {
        return response()->json(['data' => $this->judging->jurorsProgress()]);
    }

    public function setState(Request $request): JsonResponse
    {
        $validated = $request->validate(['open' => ['required', 'boolean']]);
        /** @var User $actor */
        $actor = $request->user();
        $this->settings->update([ContestSettingKey::JudgingOpen->value => (bool) $validated['open']], $actor);

        return response()->json(['data' => $this->judging->jurorsProgress()]);
    }
}
