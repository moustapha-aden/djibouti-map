<?php

namespace App\Modules\ContestCore\Services;

use App\Modules\ContestCore\Enums\GuardianConsentStatus;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Read-only figures of the contest for the pilots (question Q20: the whole country, with an
 * optional city filter). Aggregates only: no name, no phone, no photo.
 */
class ContestDashboardService
{
    /** Days shown in the registrations chart. */
    public const TIMELINE_DAYS = 30;

    public function __construct(private readonly ContestSettings $settings) {}

    /**
     * @return array{
     *     totals: array<string, int>,
     *     places: array{offered: int, reserved: int, communes_open: int, communes_total: int, communes_covered: int},
     *     photos: array<string, int>,
     *     judging: array{open: bool, validated: int, fully_scored: int, minimum: int},
     *     registrations: list<array{date: string, count: int}>,
     *     by_city: list<array<string, mixed>>,
     *     by_school: list<array<string, mixed>>,
     *     by_commune: list<array<string, mixed>>
     * }
     */
    public function summary(?int $cityId): array
    {
        return [
            'totals' => $this->totals($cityId),
            'places' => $this->places($cityId),
            'photos' => $this->photos($cityId),
            'judging' => $this->judging($cityId),
            'registrations' => $this->registrations($cityId),
            'by_city' => $this->byCity($cityId),
            'by_school' => $this->bySchool($cityId),
            'by_commune' => $this->byCommune($cityId),
        ];
    }

    /**
     * @return array{participants: int, minors: int, consents_pending: int, teams: int, in_team: int, solo: int, with_reservation: int}
     */
    private function totals(?int $cityId): array
    {
        $participants = $this->participants($cityId)
            ->selectRaw('count(*) AS participants')
            ->selectRaw('count(*) FILTER (WHERE p.guardian_consent_status <> ?) AS minors', [GuardianConsentStatus::NotRequired->value])
            ->selectRaw('count(*) FILTER (WHERE p.guardian_consent_status = ?) AS consents_pending', [GuardianConsentStatus::Pending->value])
            ->selectRaw('count(m.id) AS in_team')
            ->selectRaw('count(*) FILTER (WHERE r_solo.id IS NOT NULL OR r_team.id IS NOT NULL) AS with_reservation')
            ->leftJoin('contest_team_members as m', 'm.participant_id', '=', 'p.id')
            ->leftJoin('contest_reservations as r_solo', 'r_solo.participant_id', '=', 'p.id')
            ->leftJoin('contest_reservations as r_team', 'r_team.team_id', '=', 'm.team_id')
            ->first();
        $teams = DB::table('contest_teams')->whereNull('dissolved_at')->when($cityId, fn (Builder $query) => $query->where('city_id', $cityId))->count();

        return [
            'participants' => (int) $participants->participants,
            'minors' => (int) $participants->minors,
            'consents_pending' => (int) $participants->consents_pending,
            'teams' => $teams,
            'in_team' => (int) $participants->in_team,
            'solo' => (int) $participants->participants - (int) $participants->in_team,
            'with_reservation' => (int) $participants->with_reservation,
        ];
    }

    /**
     * @return array{offered: int, reserved: int, communes_open: int, communes_total: int, communes_covered: int}
     */
    private function places(?int $cityId): array
    {
        $row = DB::table('contest_communes as cc')
            ->when($cityId, fn (Builder $query) => $query->where('cc.city_id', $cityId))
            ->selectRaw('coalesce(sum(cc.capacity) FILTER (WHERE cc.is_open), 0) AS offered')
            ->selectRaw('count(*) FILTER (WHERE cc.is_open) AS communes_open')
            ->selectRaw('count(*) AS communes_total')
            ->selectRaw('count(*) FILTER (WHERE EXISTS (SELECT 1 FROM contest_submissions s WHERE s.commune_id = cc.id AND s.status = ?)) AS communes_covered', [SubmissionStatus::Validated->value])
            ->first();
        $reserved = DB::table('contest_reservations as r')
            ->join('contest_communes as cc', 'cc.id', '=', 'r.commune_id')
            ->when($cityId, fn (Builder $query) => $query->where('cc.city_id', $cityId))
            ->sum('r.places');

        return [
            'offered' => (int) $row->offered,
            'reserved' => (int) $reserved,
            'communes_open' => (int) $row->communes_open,
            'communes_total' => (int) $row->communes_total,
            'communes_covered' => (int) $row->communes_covered,
        ];
    }

    /**
     * Photos per status, every status present (zero when none).
     *
     * @return array<string, int>
     */
    private function photos(?int $cityId): array
    {
        $counts = $this->submissions($cityId)->selectRaw('s.status, count(*) AS total')->groupBy('s.status')->pluck('total', 'status');
        $photos = [];
        foreach (SubmissionStatus::cases() as $status) {
            $photos[$status->value] = (int) ($counts[$status->value] ?? 0);
        }

        return $photos;
    }

    /**
     * @return array{open: bool, validated: int, fully_scored: int, minimum: int}
     */
    private function judging(?int $cityId): array
    {
        $minimum = $this->settings->minScoresPerPhoto();
        $row = $this->submissions($cityId)
            ->where('s.status', SubmissionStatus::Validated->value)
            ->selectRaw('count(*) AS validated')
            ->selectRaw('count(*) FILTER (WHERE (SELECT count(*) FROM contest_scores sc WHERE sc.submission_id = s.id) >= ?) AS fully_scored', [$minimum])
            ->first();

        return [
            'open' => $this->settings->judgingOpen(),
            'validated' => (int) $row->validated,
            'fully_scored' => (int) $row->fully_scored,
            'minimum' => $minimum,
        ];
    }

    /**
     * Registrations per day over the last days, every day present.
     *
     * @return list<array{date: string, count: int}>
     */
    private function registrations(?int $cityId): array
    {
        $from = now()->startOfDay()->subDays(self::TIMELINE_DAYS - 1);
        $counts = $this->participants($cityId)
            ->where('p.created_at', '>=', $from)
            ->selectRaw("to_char(p.created_at, 'YYYY-MM-DD') AS day, count(*) AS total")
            ->groupBy('day')
            ->pluck('total', 'day');

        $days = [];
        for ($day = $from->copy(); $day->lte(now()); $day->addDay()) {
            $key = $day->format('Y-m-d');
            $days[] = ['date' => $key, 'count' => (int) ($counts[$key] ?? 0)];
        }

        return $days;
    }

    /**
     * @return list<array{id: int, name: string, registration_open: bool, participants: int, consents_pending: int, teams: int, communes_open: int, places_offered: int, places_reserved: int, photos_validated: int}>
     */
    private function byCity(?int $cityId): array
    {
        return DB::table('contest_cities as c')
            ->when($cityId, fn (Builder $query) => $query->where('c.id', $cityId))
            ->select('c.id', 'c.display_name as name', 'c.registration_open')
            ->selectSub(fn (Builder $query) => $query->from('contest_participants as p')->whereColumn('p.city_id', 'c.id')->selectRaw('count(*)'), 'participants')
            ->selectSub(fn (Builder $query) => $query->from('contest_participants as p')->whereColumn('p.city_id', 'c.id')->where('p.guardian_consent_status', GuardianConsentStatus::Pending->value)->selectRaw('count(*)'), 'consents_pending')
            ->selectSub(fn (Builder $query) => $query->from('contest_teams as t')->whereColumn('t.city_id', 'c.id')->whereNull('t.dissolved_at')->selectRaw('count(*)'), 'teams')
            ->selectSub(fn (Builder $query) => $query->from('contest_communes as cc')->whereColumn('cc.city_id', 'c.id')->where('cc.is_open', true)->selectRaw('count(*)'), 'communes_open')
            ->selectSub(fn (Builder $query) => $query->from('contest_communes as cc')->whereColumn('cc.city_id', 'c.id')->where('cc.is_open', true)->selectRaw('coalesce(sum(cc.capacity), 0)'), 'places_offered')
            ->selectSub(fn (Builder $query) => $query->from('contest_reservations as r')->join('contest_communes as cc', 'cc.id', '=', 'r.commune_id')->whereColumn('cc.city_id', 'c.id')->selectRaw('coalesce(sum(r.places), 0)'), 'places_reserved')
            ->selectSub(fn (Builder $query) => $query->from('contest_submissions as s')->join('contest_communes as cc', 'cc.id', '=', 's.commune_id')->whereColumn('cc.city_id', 'c.id')->where('s.status', SubmissionStatus::Validated->value)->selectRaw('count(*)'), 'photos_validated')
            ->orderBy('c.display_name')
            ->get()
            ->map(fn (object $row): array => [
                'id' => (int) $row->id,
                'name' => $row->name,
                'registration_open' => (bool) $row->registration_open,
                'participants' => (int) $row->participants,
                'consents_pending' => (int) $row->consents_pending,
                'teams' => (int) $row->teams,
                'communes_open' => (int) $row->communes_open,
                'places_offered' => (int) $row->places_offered,
                'places_reserved' => (int) $row->places_reserved,
                'photos_validated' => (int) $row->photos_validated,
            ])
            ->all();
    }

    /**
     * Schools with at least one participant, most active first; participants without a school
     * are grouped on one line (id null).
     *
     * @return list<array{id: int|null, name: string|null, city: string, participants: int, teams: int, photos_validated: int}>
     */
    private function bySchool(?int $cityId): array
    {
        return $this->participants($cityId)
            ->join('contest_cities as c', 'c.id', '=', 'p.city_id')
            ->leftJoin('contest_schools as sch', 'sch.id', '=', 'p.school_id')
            ->leftJoin('contest_team_members as m', 'm.participant_id', '=', 'p.id')
            ->groupBy('sch.id', 'sch.name', 'p.city_id', 'c.display_name')
            ->select('sch.id', 'sch.name', 'c.display_name as city')
            ->selectRaw('count(DISTINCT p.id) AS participants')
            ->selectRaw('count(DISTINCT m.team_id) AS teams')
            ->selectRaw('(SELECT count(*) FROM contest_submissions s JOIN contest_participants p2 ON p2.id = s.participant_id WHERE s.status = ? AND p2.school_id IS NOT DISTINCT FROM sch.id AND p2.city_id = p.city_id) AS photos_validated', [SubmissionStatus::Validated->value])
            ->orderByDesc('participants')
            ->orderBy('sch.name')
            ->get()
            ->map(fn (object $row): array => [
                'id' => $row->id !== null ? (int) $row->id : null,
                'name' => $row->name,
                'city' => $row->city,
                'participants' => (int) $row->participants,
                'teams' => (int) $row->teams,
                'photos_validated' => (int) $row->photos_validated,
            ])
            ->all();
    }

    /**
     * @return list<array{id: int, name: string, city: string, is_open: bool, capacity: int, reserved: int, photos_sent: int, photos_validated: int}>
     */
    private function byCommune(?int $cityId): array
    {
        $sent = array_values(array_map(fn (SubmissionStatus $status): string => $status->value, array_filter(SubmissionStatus::cases(), fn (SubmissionStatus $status): bool => ! in_array($status, [SubmissionStatus::Refused, SubmissionStatus::Withdrawn], true))));

        return DB::table('contest_communes as cc')
            ->join('districts as d', 'd.id', '=', 'cc.district_id')
            ->join('contest_cities as c', 'c.id', '=', 'cc.city_id')
            ->when($cityId, fn (Builder $query) => $query->where('cc.city_id', $cityId))
            ->select('cc.id', 'd.name', 'c.display_name as city', 'cc.is_open', 'cc.capacity')
            ->selectSub(fn (Builder $query) => $query->from('contest_reservations as r')->whereColumn('r.commune_id', 'cc.id')->selectRaw('coalesce(sum(r.places), 0)'), 'reserved')
            ->selectSub(fn (Builder $query) => $query->from('contest_submissions as s')->whereColumn('s.commune_id', 'cc.id')->whereIn('s.status', $sent)->selectRaw('count(*)'), 'photos_sent')
            ->selectSub(fn (Builder $query) => $query->from('contest_submissions as s')->whereColumn('s.commune_id', 'cc.id')->where('s.status', SubmissionStatus::Validated->value)->selectRaw('count(*)'), 'photos_validated')
            ->orderBy('c.display_name')
            ->orderBy('d.name')
            ->get()
            ->map(fn (object $row): array => [
                'id' => (int) $row->id,
                'name' => $row->name,
                'city' => $row->city,
                'is_open' => (bool) $row->is_open,
                'capacity' => (int) $row->capacity,
                'reserved' => (int) $row->reserved,
                'photos_sent' => (int) $row->photos_sent,
                'photos_validated' => (int) $row->photos_validated,
            ])
            ->all();
    }

    private function participants(?int $cityId): Builder
    {
        return DB::table('contest_participants as p')->when($cityId, fn (Builder $query) => $query->where('p.city_id', $cityId));
    }

    /** Photos of the communes of the city (all cities without filter). */
    private function submissions(?int $cityId): Builder
    {
        return DB::table('contest_submissions as s')
            ->when($cityId, fn (Builder $query) => $query->join('contest_communes as cc', 'cc.id', '=', 's.commune_id')->where('cc.city_id', $cityId));
    }
}
