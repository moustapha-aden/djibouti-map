<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestCore\Services\Sms\SmsSender;
use Illuminate\Http\JsonResponse;

/**
 * Public configuration of the contest, read by the /patrimoine pages.
 */
class ContestConfigController extends Controller
{
    public function __invoke(ContestSettings $settings, SmsSender $sms): JsonResponse
    {
        return response()->json(['data' => [
            // The interface shows a "simulation" banner: SMS codes are displayed, not sent.
            'sms_simulated' => $sms->isSimulated(),
            'gps_tolerance_m' => $settings->gpsToleranceMeters(),
            'max_photos_per_participant' => $settings->maxPhotosPerParticipant(),
            'judging_open' => $settings->isJudgingOpen(),
            'max_team_members' => $settings->maxTeamMembers(),
            'majority_age' => $settings->majorityAge(),
            'rules_version' => $settings->rulesVersion(),
        ]]);
    }
}
