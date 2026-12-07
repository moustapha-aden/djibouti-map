<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestSubmissions\Services\SubmissionService;
use App\Modules\ContestTerritory\Models\ContestCommune;
use App\Modules\ContestTerritory\Services\CommuneService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Commune reservation. A group (the participant's team, or the participant alone) takes one
 * place (question Q1) and may change or cancel its reservation until a photo has been sent
 * (Q2). The commune row is locked so capacity is never exceeded,
 * even when two groups click at the same time.
 */
class ReservationService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly CommuneService $communes,
    ) {}

    /**
     * Open communes of the participant's city with their remaining places, outline and
     * neighbourhoods (to choose after the commune).
     *
     * @return array{type: string, features: list<array{type: string, properties: array<string, mixed>, geometry: array<string, mixed>|null}>}
     */
    public function availableCommunes(ContestParticipant $participant): array
    {
        $collection = $this->communes->featureCollection((int) $participant->city_id, all: false);
        $districtIds = array_map(fn (array $feature): int => $feature['properties']['district_id'], $collection['features']);
        $neighborhoods = DB::table('neighborhoods')->whereIn('district_id', $districtIds)->orderBy('name')->get(['id', 'name', 'district_id'])->groupBy('district_id');
        foreach ($collection['features'] as &$feature) {
            $feature['properties']['neighborhoods'] = ($neighborhoods[$feature['properties']['district_id']] ?? collect())
                ->map(fn (object $neighborhood): array => ['id' => (int) $neighborhood->id, 'name' => $neighborhood->name])
                ->values()
                ->all();
        }
        unset($feature);

        return $collection;
    }

    /**
     * Reserves a commune and, optionally, one of its neighbourhoods. Without `$neighborhoodGiven`
     * the neighbourhood already chosen is kept when the commune does not change.
     */
    public function reserve(ContestParticipant $participant, int $communeId, User $actor, ?int $neighborhoodId = null, bool $neighborhoodGiven = false): ContestReservation
    {
        if (! $participant->guardian_consent_status->allowsParticipation()) {
            throw new HttpException(403, 'L\'autorisation parentale est encore en attente : la réservation sera possible une fois accordée.');
        }
        if (! $participant->city->registration_open) {
            throw new HttpException(409, 'Les inscriptions sont fermées dans votre ville.');
        }

        return DB::transaction(function () use ($participant, $communeId, $actor, $neighborhoodId, $neighborhoodGiven): ContestReservation {
            $commune = ContestCommune::query()
                ->with('district:id,name')
                ->whereKey($communeId)
                ->where('city_id', $participant->city_id)
                ->where('is_open', true)
                ->lockForUpdate()
                ->first();
            if ($commune === null) {
                throw ValidationException::withMessages(['commune_id' => 'Cette commune n\'est pas ouverte à la réservation dans votre ville.']);
            }

            $teamId = $participant->membership()->value('team_id');
            $current = ContestReservation::query()
                ->when($teamId !== null, fn ($query) => $query->where('team_id', $teamId), fn ($query) => $query->where('participant_id', $participant->id))
                ->lockForUpdate()
                ->first();

            if ($neighborhoodId !== null && ! DB::table('neighborhoods')->where('id', $neighborhoodId)->where('district_id', $commune->district_id)->exists()) {
                throw ValidationException::withMessages(['neighborhood_id' => 'Ce quartier n\'appartient pas à cette commune.']);
            }

            if ($current?->commune_id === $commune->id) {
                // Same commune: only the neighbourhood may change (allowed even after photos).
                if ($neighborhoodGiven && $current->neighborhood_id !== $neighborhoodId) {
                    $previousNeighborhood = $current->neighborhood_id;
                    $current->forceFill(['neighborhood_id' => $neighborhoodId])->save();
                    $this->audit->record('reservation_neighborhood_changed', 'contest_commune', $commune->id, $commune->journalLabel(), [
                        'neighborhood_id' => ['old' => $previousNeighborhood, 'new' => $neighborhoodId],
                    ], actor: $actor);
                }

                return $current;
            }
            if ($current !== null) {
                $this->ensureNoPhotos($participant, $teamId);
            }

            $taken = (int) ContestReservation::query()->where('commune_id', $commune->id)->sum('places');
            if ($taken >= $commune->capacity) {
                throw new HttpException(409, "La commune {$commune->journalLabel()} est complète. Choisissez-en une autre.");
            }

            $previous = $current?->commune_id;
            $reservation = $current ?? new ContestReservation;
            $reservation->forceFill([
                'commune_id' => $commune->id,
                'neighborhood_id' => $neighborhoodId,
                'team_id' => $teamId,
                'participant_id' => $teamId === null ? $participant->id : null,
                'places' => 1,
                'reserved_by' => $actor->id,
            ])->save();

            $this->audit->record($previous === null ? 'reserved' : 'reservation_changed', 'contest_commune', $commune->id, $commune->journalLabel(), [
                'group' => $teamId !== null ? "équipe #{$teamId}" : $participant->journalLabel(),
                'previous_commune_id' => $previous,
                'neighborhood_id' => $neighborhoodId,
            ], actor: $actor);

            return $reservation;
        });
    }

    public function cancel(ContestParticipant $participant, User $actor): void
    {
        DB::transaction(function () use ($participant, $actor): void {
            $teamId = $participant->membership()->value('team_id');
            $reservation = ContestReservation::query()
                ->with('commune.district:id,name')
                ->when($teamId !== null, fn ($query) => $query->where('team_id', $teamId), fn ($query) => $query->where('participant_id', $participant->id))
                ->lockForUpdate()
                ->first();
            if ($reservation === null) {
                throw new HttpException(404, 'Aucune réservation à annuler.');
            }
            $this->ensureNoPhotos($participant, $teamId);
            $reservation->delete();

            $this->audit->record('reservation_cancelled', 'contest_commune', $reservation->commune_id, $reservation->commune?->journalLabel(), [
                'group' => $teamId !== null ? "équipe #{$teamId}" : $participant->journalLabel(),
            ], actor: $actor);
        });
    }

    /** Question Q2: once the group has sent photos, its commune can no longer change. */
    private function ensureNoPhotos(ContestParticipant $participant, ?int $teamId): void
    {
        if (SubmissionService::groupHasPhotos($participant, $teamId)) {
            throw new HttpException(409, 'Des photos ont déjà été envoyées pour cette commune : la réservation ne peut plus être changée.');
        }
    }
}
