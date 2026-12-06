<?php

namespace App\Modules\Users\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Users\Http\Requests\LoginRequest;
use App\Modules\Users\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Sanctum SPA authentication: the session lives in an HttpOnly cookie, never in
 * JavaScript. Only requests from the frontend (stateful domains) can log in.
 * There is no public registration: administrators create the accounts.
 */
class AuthController extends Controller
{
    private const INVALID_CREDENTIALS = 'Adresse e-mail ou mot de passe incorrect.';

    public function __construct(private readonly AuditLogger $audit) {}

    /** Current user, or null for a visitor (200 in both cases: reading stays public). */
    public function user(Request $request): JsonResponse
    {
        $user = $request->user('sanctum');

        if ($user instanceof User && ! $user->is_active) {
            $this->endSession($request);
            $user = null;
        }

        return response()->json(['data' => $user instanceof User ? new UserResource($user) : null]);
    }

    public function login(LoginRequest $request): UserResource
    {
        $this->ensureSession($request);
        $email = (string) $request->validated('email');

        if (! Auth::guard('web')->attempt(['email' => $email, 'password' => $request->validated('password')], $request->boolean('remember'))) {
            $known = User::query()->where('email', $email)->first();
            $this->audit->record('login_failed', 'user', $known?->id, $email);

            throw ValidationException::withMessages(['email' => self::INVALID_CREDENTIALS]);
        }

        /** @var User $user */
        $user = Auth::guard('web')->user();

        if (! $user->is_active) {
            $this->audit->record('login_refused', 'user', $user->id, $user->auditLabel(), ['reason' => 'compte désactivé'], actor: $user);
            $this->endSession($request);

            throw ValidationException::withMessages(['email' => 'Ce compte est désactivé. Contactez un administrateur.']);
        }

        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();
        $this->audit->record('login', 'user', $user->id, $user->auditLabel());

        return new UserResource($user);
    }

    public function logout(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $this->audit->record('logout', 'user', $user->id, $user->auditLabel());
        $this->endSession($request);

        return response()->noContent();
    }

    /** Login needs the session cookie: refuse clients outside the stateful frontend domains. */
    private function ensureSession(Request $request): void
    {
        if (! $request->hasSession()) {
            throw new HttpException(400, 'La connexion se fait depuis l\'application web Djibouti Map.');
        }
    }

    private function endSession(Request $request): void
    {
        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }
    }
}
