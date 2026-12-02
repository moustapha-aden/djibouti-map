<?php

namespace App\Modules\Users\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Closes the sessions of an account (password change, deactivation, role change):
 * database sessions are deleted, "remember me" cookies are invalidated, API tokens revoked.
 */
class SessionTerminator
{
    public function terminateOtherSessions(User $user, ?string $keepSessionId = null): void
    {
        if (config('session.driver') === 'database') {
            DB::table((string) config('session.table', 'sessions'))
                ->where('user_id', $user->id)
                ->when($keepSessionId !== null, fn ($query) => $query->where('id', '!=', $keepSessionId))
                ->delete();
        }

        $user->forceFill(['remember_token' => Str::random(60)])->save();
        $user->tokens()->delete();
    }
}
