<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Enums\OtpPurpose;
use App\Modules\ContestCore\Http\Requests\PhoneCodeRequest;
use App\Modules\ContestCore\Services\OtpService;
use App\Modules\ContestCore\Services\ParticipantService;
use App\Modules\Users\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Participant login by SMS code. The answer to a code request is the same whether the number
 * is known or not. Staff accounts log in with their e-mail (POST /auth/login).
 */
class ContestAuthController extends Controller
{
    public function __construct(
        private readonly OtpService $otp,
        private readonly ParticipantService $participants,
        private readonly AuditLogger $audit,
    ) {}

    public function requestCode(PhoneCodeRequest $request): JsonResponse
    {
        $simulated = $this->otp->send((string) $request->phone(), OtpPurpose::Login);

        return response()->json([
            'message' => 'Un code vous a été envoyé par SMS. Il est valable 5 minutes.',
            // Simulation only (never in production): the interface shows the code at the top of the screen.
            'simulated_sms' => $simulated,
        ]);
    }

    public function verify(PhoneCodeRequest $request): JsonResponse
    {
        if (! $request->hasSession()) {
            throw new HttpException(400, 'La connexion se fait depuis l\'application web du concours.');
        }
        $phone = (string) $request->phone();
        $this->otp->verify($phone, OtpPurpose::Login, (string) $request->validated('code'));

        ['user' => $user, 'created' => $created] = $this->participants->accountForPhone($phone);

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();
        $this->audit->record('login', 'user', $user->id, $user->auditLabel(), ['method' => 'sms'], actor: $user);

        return response()->json(['data' => [
            'user' => new UserResource($user),
            'new_account' => $created,
            'registered' => $user->participant()->exists(),
        ]]);
    }
}
