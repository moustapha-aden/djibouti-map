<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestCore\Enums\GuardianConsentStatus;
use App\Modules\ContestCore\Http\Resources\ReferentParticipantResource;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Services\ParticipantService;
use App\Modules\Geography\Support\LikePattern;
use App\Modules\Users\Enums\Permission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Referent screens: participants of the referent's school (an administrator sees every
 * school) and manual validation of parental consents.
 */
class ReferentController extends Controller
{
    public function __construct(private readonly ParticipantService $participants) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', 'nullable', 'string', 'in:pending,approved,not_required'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);
        /** @var User $user */
        $user = $request->user();
        $seesAll = $user->hasPermission(Permission::ContestAdminister);

        $participants = ContestParticipant::query()
            ->with(['city', 'school'])
            ->when(! $seesAll, fn ($query) => $query->where('school_id', $user->school_id ?? 0))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('guardian_consent_status', $status))
            ->when($filters['q'] ?? null, function ($query, string $q): void {
                $pattern = LikePattern::contains($q);
                $query->where(fn ($inner) => $inner->whereLike('first_name', $pattern)->orWhereLike('last_name', $pattern)->orWhereLike('pseudonym', $pattern));
            })
            // Pending consents first.
            ->orderByRaw('CASE guardian_consent_status WHEN ? THEN 0 ELSE 1 END', [GuardianConsentStatus::Pending->value])
            ->orderBy('last_name')
            ->limit(500)
            ->get();

        return ReferentParticipantResource::collection($participants);
    }

    public function approveConsent(Request $request, ContestParticipant $participant): ReferentParticipantResource
    {
        /** @var User $user */
        $user = $request->user();

        return new ReferentParticipantResource($this->participants->approveManually($participant, $user)->load(['city', 'school']));
    }
}
