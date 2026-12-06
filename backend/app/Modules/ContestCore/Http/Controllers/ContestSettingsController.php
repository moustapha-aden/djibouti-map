<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestCore\Http\Requests\UpdateContestSettingsRequest;
use App\Modules\ContestCore\Services\ContestSettings;
use Illuminate\Http\JsonResponse;

/**
 * Contest settings (administrators only, see routes): GPS tolerance, photo cap, judging, rules version.
 */
class ContestSettingsController extends Controller
{
    public function __construct(private readonly ContestSettings $settings) {}

    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->settings->all()]);
    }

    public function update(UpdateContestSettingsRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $this->settings->update($request->validated(), $user);

        return response()->json(['data' => $this->settings->all()]);
    }
}
