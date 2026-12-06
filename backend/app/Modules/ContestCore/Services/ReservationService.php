<?php

namespace App\Modules\ContestCore\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestSubmissions\Services\SubmissionService;
use App\Modules\ContestTerritory\Enums\SectorStatus;
use App\Modules\ContestTerritory\Models\Sector;
use App\Modules\ContestTerritory\Support\GeometrySql;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Sector reservation. A group (the participant's team, or the participant alone) takes one
 * place (question Q1) and may change or cancel its reservation (Q2; lot 3 will refuse it
 * once a photo has been sent). The sector row is locked so capacity is never exceeded,
 * even when two groups click at the same time.
 */
class ReservationService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Published sectors of the participant's city with their remaining places.
     *
     * @return array{type: string, features: list<array{type: string, properties: array<string, mixed>, geometry: array<string, mixed>|null}>}
     */
    public function availableSectors(ContestParticipant $participant): array
    {
        $rows = DB::select(
            'SELECT s.id, s.code, s.name, s.capacity, d.name AS district_name,
                    ST_AsGeoJSON(s.geometry, ?) AS geometry_geojson,
                    COALESCE(SUM(r.places), 0) AS taken
             FROM contest_sectors s
             LEFT JOIN districts d ON d.id = s.district_id
             LEFT JOIN contest_reservations r ON r.sector_id = s.id
             WHERE s.city_id = ? AND s.status = ?
             GROUP BY s.id, d.name
             ORDER BY s.code',
            [GeometrySql::PRECISION, $participant->city_id, SectorStatus::Published->value],
        );

        return [
            'type' => 'FeatureCollection',
            'features' => array_map(fn (object $row): array => [
                'type' => 'Feature',
                'properties' => [
                    'id' => (int) $row->id,
                    'code' => $row->code,
                    'name' => $row->name,
                    'district' => $row->district_name,
                    'capacity' => (int) $row->capacity,
                    'remaining' => max(0, (int) $row->capacity - (int) $row->taken),
                ],
                'geometry' => GeometrySql::decode($row->geometry_geojson),
            ], $rows),
        ];
    }

    public function reserve(ContestParticipant $participant, int $sectorId, User $actor): ContestReservation
    {
        if (! $participant->guardian_consent_status->allowsParticipation()) {
            throw new HttpException(403, 'L\'autorisation parentale est encore en attente : la réservation sera possible une fois accordée.');
        }
        if (! $participant->city->registration_open) {
            throw new HttpException(409, 'Les inscriptions sont fermées dans votre ville.');
        }

        return DB::transaction(function () use ($participant, $sectorId, $actor): ContestReservation {
            $sector = Sector::query()
                ->whereKey($sectorId)
                ->where('city_id', $participant->city_id)
                ->where('status', SectorStatus::Published->value)
                ->lockForUpdate()
                ->first();
            if ($sector === null) {
                throw ValidationException::withMessages(['sector_id' => 'Ce secteur n\'est pas ouvert à la réservation dans votre ville.']);
            }

            $teamId = $participant->membership()->value('team_id');
            $current = ContestReservation::query()
                ->when($teamId !== null, fn ($query) => $query->where('team_id', $teamId), fn ($query) => $query->where('participant_id', $participant->id))
                ->lockForUpdate()
                ->first();

            if ($current?->sector_id === $sector->id) {
                return $current;
            }
            if ($current !== null) {
                $this->ensureNoPhotos($participant, $teamId);
            }

            $taken = (int) ContestReservation::query()->where('sector_id', $sector->id)->sum('places');
            if ($taken >= $sector->capacity) {
                throw new HttpException(409, "Le secteur {$sector->code} est complet. Choisissez-en un autre.");
            }

            $previous = $current?->sector_id;
            $reservation = $current ?? new ContestReservation;
            $reservation->forceFill([
                'sector_id' => $sector->id,
                'team_id' => $teamId,
                'participant_id' => $teamId === null ? $participant->id : null,
                'places' => 1,
                'reserved_by' => $actor->id,
            ])->save();

            $this->audit->record($previous === null ? 'reserved' : 'reservation_changed', 'contest_sector', $sector->id, $sector->code, [
                'group' => $teamId !== null ? "équipe #{$teamId}" : $participant->journalLabel(),
                'previous_sector_id' => $previous,
            ], actor: $actor);

            return $reservation;
        });
    }

    public function cancel(ContestParticipant $participant, User $actor): void
    {
        DB::transaction(function () use ($participant, $actor): void {
            $teamId = $participant->membership()->value('team_id');
            $reservation = ContestReservation::query()
                ->with('sector')
                ->when($teamId !== null, fn ($query) => $query->where('team_id', $teamId), fn ($query) => $query->where('participant_id', $participant->id))
                ->lockForUpdate()
                ->first();
            if ($reservation === null) {
                throw new HttpException(404, 'Aucune réservation à annuler.');
            }
            $this->ensureNoPhotos($participant, $teamId);
            $reservation->delete();

            $this->audit->record('reservation_cancelled', 'contest_sector', $reservation->sector_id, $reservation->sector?->code, [
                'group' => $teamId !== null ? "équipe #{$teamId}" : $participant->journalLabel(),
            ], actor: $actor);
        });
    }

    /** Question Q2: once the group has sent photos, its sector can no longer change. */
    private function ensureNoPhotos(ContestParticipant $participant, ?int $teamId): void
    {
        if (SubmissionService::groupHasPhotos($participant, $teamId)) {
            throw new HttpException(409, 'Des photos ont déjà été envoyées pour ce secteur : la réservation ne peut plus être changée.');
        }
    }
}
