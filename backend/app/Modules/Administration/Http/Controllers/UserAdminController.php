<?php

namespace App\Modules\Administration\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Administration\Http\Requests\StoreUserRequest;
use App\Modules\Administration\Http\Requests\UpdateUserRequest;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\Geography\Support\LikePattern;
use App\Modules\Users\Enums\UserRole;
use App\Modules\Users\Http\Resources\UserResource;
use App\Modules\Users\Services\SessionTerminator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * User management (administrators only, see routes): list, role and activation.
 */
class UserAdminController extends Controller
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly SessionTerminator $sessions,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'role' => ['sometimes', Rule::enum(UserRole::class)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $users = User::query()
            ->when($filters['q'] ?? null, fn (Builder $query, string $search) => $query->where(
                fn (Builder $query) => $query->whereLike('name', LikePattern::contains($search))->orWhereLike('email', LikePattern::contains($search)),
            ))
            ->when($filters['role'] ?? null, fn (Builder $query, string $role) => $query->where('role', $role))
            ->orderBy('name')
            ->paginate($filters['per_page'] ?? 25);

        return UserResource::collection($users);
    }

    /** New account with its role and an initial password, to be replaced at the first login. */
    public function store(StoreUserRequest $request): JsonResponse
    {
        $user = DB::transaction(function () use ($request): User {
            $user = new User($request->safe()->only(['name', 'email', 'password']));
            $user->role = UserRole::from((string) $request->validated('role'));
            $user->school_id = $user->role === UserRole::Referent ? $request->validated('school_id') : null;
            $user->must_change_password = true;
            $user->save();
            $this->audit->record('user_created', 'user', $user->id, $user->auditLabel(), ['role' => $user->role->value, 'school_id' => $user->school_id]);

            return $user;
        });

        return (new UserResource($user->refresh()))->response()->setStatusCode(201);
    }

    /** Role or activation change; the account's sessions are closed so it takes effect at once. */
    public function update(UpdateUserRequest $request, User $user): UserResource
    {
        $changes = DB::transaction(function () use ($request, $user): array {
            $before = ['role' => $user->role->value, 'is_active' => $user->is_active, 'school_id' => $user->school_id];
            if ($request->has('role')) {
                $user->role = UserRole::from((string) $request->validated('role'));
            }
            if ($request->has('is_active')) {
                $user->is_active = $request->boolean('is_active');
            }
            if ($request->has('school_id')) {
                $user->school_id = $request->validated('school_id');
            }
            // Only a referent has a school.
            if ($user->role !== UserRole::Referent) {
                $user->school_id = null;
            }
            $after = ['role' => $user->role->value, 'is_active' => $user->is_active, 'school_id' => $user->school_id];
            $changes = AuditLogger::diff($before, $after, ['role', 'is_active', 'school_id']);
            if ($changes === []) {
                return [];
            }
            $user->save();

            $action = match (true) {
                isset($changes['is_active']) && ! $user->is_active => 'user_deactivated',
                isset($changes['is_active']) => 'user_activated',
                isset($changes['role']) => 'role_changed',
                default => 'school_changed',
            };
            $this->audit->record($action, 'user', $user->id, $user->auditLabel(), $changes);

            return $changes;
        });

        if ($changes !== []) {
            $this->sessions->terminateOtherSessions($user);
        }

        return new UserResource($user->refresh());
    }
}
