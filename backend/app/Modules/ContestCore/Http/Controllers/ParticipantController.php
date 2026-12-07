<?php

namespace App\Modules\ContestCore\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\ContestCore\Http\Requests\ParticipantActionRequest;
use App\Modules\ContestCore\Http\Requests\RegisterParticipantRequest;
use App\Modules\ContestCore\Http\Resources\ParticipantProfileResource;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Services\ParticipantService;
use App\Modules\ContestCore\Services\ReservationService;
use App\Modules\ContestCore\Services\TeamService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * The participant's own space: profile, registration, parental consent code, team and
 * commune reservation.
 */
class ParticipantController extends Controller
{
    public function __construct(
        private readonly ParticipantService $participants,
        private readonly TeamService $teams,
        private readonly ReservationService $reservations,
    ) {}

    public function me(Request $request): ParticipantProfileResource
    {
        return new ParticipantProfileResource($this->user($request));
    }

    public function register(RegisterParticipantRequest $request): JsonResponse
    {
        $user = $this->user($request);
        $result = $this->participants->register($user, $request->registration());

        return response()->json([
            'data' => (new ParticipantProfileResource($user->refresh()))->toArray($request),
            'simulated_sms' => $result['simulated_sms'],
        ], 201);
    }

    public function resendGuardianCode(Request $request): JsonResponse
    {
        $simulated = $this->participants->resendGuardianCode($this->participant($request));

        return response()->json(['message' => 'Un nouveau code a été envoyé à votre parent.', 'simulated_sms' => $simulated]);
    }

    public function verifyGuardianCode(ParticipantActionRequest $request): ParticipantProfileResource
    {
        $this->participants->verifyGuardianCode($this->participant($request), (string) $request->validated('code'));

        return new ParticipantProfileResource($this->user($request));
    }

    public function createTeam(ParticipantActionRequest $request): ParticipantProfileResource
    {
        $this->teams->create($this->participant($request), trim((string) $request->validated('name')), $this->user($request));

        return new ParticipantProfileResource($this->user($request));
    }

    public function joinTeam(ParticipantActionRequest $request): ParticipantProfileResource
    {
        $this->teams->join($this->participant($request), (string) $request->validated('invite_code'), $this->user($request));

        return new ParticipantProfileResource($this->user($request));
    }

    public function leaveTeam(Request $request): ParticipantProfileResource
    {
        $this->teams->leave($this->participant($request), $this->user($request));

        return new ParticipantProfileResource($this->user($request));
    }

    public function communes(Request $request): JsonResponse
    {
        return response()->json($this->reservations->availableCommunes($this->participant($request)));
    }

    public function reserve(ParticipantActionRequest $request): ParticipantProfileResource
    {
        $this->reservations->reserve(
            $this->participant($request),
            (int) $request->validated('commune_id'),
            $this->user($request),
            $request->validated('neighborhood_id') !== null ? (int) $request->validated('neighborhood_id') : null,
            $request->has('neighborhood_id'),
        );

        return new ParticipantProfileResource($this->user($request));
    }

    public function cancelReservation(Request $request): Response
    {
        $this->reservations->cancel($this->participant($request), $this->user($request));

        return response()->noContent();
    }

    private function user(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function participant(Request $request): ContestParticipant
    {
        $participant = $this->user($request)->participant()->with('city')->first();
        if ($participant === null) {
            throw new HttpException(409, 'Terminez d\'abord votre inscription au concours.');
        }

        return $participant;
    }
}
