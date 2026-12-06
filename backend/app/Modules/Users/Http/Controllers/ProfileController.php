<?php

namespace App\Modules\Users\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Users\Http\Requests\UpdatePasswordRequest;
use App\Modules\Users\Http\Requests\UpdateProfileRequest;
use App\Modules\Users\Http\Resources\UserResource;
use App\Modules\Users\Services\SessionTerminator;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class ProfileController extends Controller
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly SessionTerminator $sessions,
    ) {}

    public function update(UpdateProfileRequest $request): UserResource
    {
        /** @var User $user */
        $user = $request->user();

        DB::transaction(function () use ($request, $user): void {
            $before = AuditLogger::snapshot($user->getAttributes(), ['name', 'email']);
            $user->fill($request->validated());
            $changes = AuditLogger::diff($before, $request->validated(), ['name', 'email']);
            if ($changes === []) {
                return;
            }
            $user->save();
            $this->audit->record('profile_updated', 'user', $user->id, $user->auditLabel(), $changes);
        });

        return new UserResource($user->refresh());
    }

    /** New password (also ends the first-login step): every other session of the account is closed. */
    public function password(UpdatePasswordRequest $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        DB::transaction(function () use ($request, $user): void {
            $user->password = $request->validated('password');
            $user->must_change_password = false;
            $user->save();
            $this->audit->record('password_changed', 'user', $user->id, $user->auditLabel());
        });

        $this->sessions->terminateOtherSessions($user, $request->hasSession() ? $request->session()->getId() : null);
        if ($request->hasSession()) {
            $request->session()->regenerate();
        }

        return response()->noContent();
    }
}
