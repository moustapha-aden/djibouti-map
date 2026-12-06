<?php

namespace App\Modules\Users\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * First login: while an account still uses the password given by the administrator, every
 * change is refused except choosing a new password and logging out. Reading stays allowed.
 */
class EnsurePasswordChanged
{
    /** Routes still reachable before the password is changed. */
    private const ALLOWED_ROUTES = ['api.v1.profile.password', 'api.v1.auth.logout', 'api.v1.auth.login'];

    public function handle(Request $request, Closure $next): Response
    {
        $user = auth('sanctum')->user();

        if (
            $user instanceof User
            && $user->must_change_password
            && ! $request->isMethodSafe()
            && ! in_array($request->route()?->getName(), self::ALLOWED_ROUTES, true)
        ) {
            return response()->json([
                'message' => 'Choisissez d\'abord votre propre mot de passe (première connexion).',
                'code' => 'password_change_required',
            ], 403);
        }

        return $next($request);
    }
}
