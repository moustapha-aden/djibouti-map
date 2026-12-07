<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\ContestCore\Enums\GuardianConsentStatus;
use App\Modules\ContestCore\Http\Resources\AdminParticipantResource;
use App\Modules\ContestCore\Http\Resources\AdminTeamResource;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestTeam;
use App\Modules\ContestCore\Services\ParticipantAdminService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

/** Participants and teams (administrators). */
class ParticipantAdminController extends Controller
{
    public function __construct(private readonly ParticipantAdminService $admin) {}

    public function participants(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'city_id' => ['nullable', 'integer', 'min:1'],
            'school_id' => ['nullable', 'integer', 'min:1'],
            'consent' => ['nullable', Rule::enum(GuardianConsentStatus::class)],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        return AdminParticipantResource::collection($this->admin->participants([
            'city_id' => isset($data['city_id']) ? (int) $data['city_id'] : null,
            'school_id' => isset($data['school_id']) ? (int) $data['school_id'] : null,
            'consent' => $data['consent'] ?? null,
            'q' => $data['q'] ?? null,
        ]));
    }

    public function update(Request $request, ContestParticipant $participant): AdminParticipantResource
    {
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        $this->admin->setActive($participant, (bool) $data['is_active'], $request->user());

        return new AdminParticipantResource($participant->fresh(['user', 'city', 'school', 'membership.team'])->loadCount('submissions'));
    }

    public function destroy(Request $request, ContestParticipant $participant): JsonResponse
    {
        $this->admin->delete($participant, $request->user());

        return response()->json(null, 204);
    }

    public function teams(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'city_id' => ['nullable', 'integer', 'min:1'],
            'q' => ['nullable', 'string', 'max:100'],
            'dissolved' => ['nullable', 'boolean'],
        ]);

        return AdminTeamResource::collection($this->admin->teams([
            'city_id' => isset($data['city_id']) ? (int) $data['city_id'] : null,
            'q' => $data['q'] ?? null,
            'dissolved' => $request->boolean('dissolved'),
        ]));
    }

    public function removeMember(Request $request, ContestTeam $team, ContestParticipant $participant): AdminTeamResource
    {
        return $this->team($this->admin->removeMember($team, $participant, $request->user()));
    }

    public function dissolve(Request $request, ContestTeam $team): AdminTeamResource
    {
        return $this->team($this->admin->dissolve($team, $request->user()));
    }

    private function team(ContestTeam $team): AdminTeamResource
    {
        return new AdminTeamResource($team->load(['school', 'members.participant.user', 'reservation.commune.district'])->loadCount('submissions'));
    }
}
