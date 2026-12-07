<?php

namespace App\Modules\ContestSubmissions\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestSubmissions\Enums\ModerationDecision;
use App\Modules\ContestSubmissions\Enums\ModerationReason;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Models\SubmissionDecision;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Moderation of the contest photos (plan, section 4.5): a queue (oldest first), checks
 * computed by PostGIS on the current shot, and one final decision per sending. Moderators
 * never see who the author is: only the pseudonym and whether they are a minor.
 */
class ModerationService
{
    /** GPS accuracy considered good (metres). */
    public const GOOD_ACCURACY_M = 25;

    /** Possible duplicate: another photo taken this close (metres)… */
    public const DUPLICATE_DISTANCE_M = 30;

    /** …and this close in time (minutes). */
    public const DUPLICATE_MINUTES = 15;

    private const PER_PAGE = 20;

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly ContestSettings $settings,
    ) {}

    /**
     * @param  array{status?: string|null, city_id?: int|null, commune_id?: int|null}  $filters
     * @return LengthAwarePaginator<int, Submission>
     */
    public function queue(array $filters): LengthAwarePaginator
    {
        $status = $filters['status'] ?? SubmissionStatus::Submitted->value;

        return Submission::query()
            ->where('status', '!=', SubmissionStatus::Refused->value)
            ->when($status !== '' && $status !== null, fn ($query) => $query->where('status', $status))
            ->when($filters['commune_id'] ?? null, fn ($query, $communeId) => $query->where('commune_id', $communeId))
            ->when($filters['city_id'] ?? null, fn ($query, $cityId) => $query->whereHas('commune', fn ($commune) => $commune->where('city_id', $cityId)))
            ->with(['currentRevision', 'commune.district:id,name', 'neighborhood:id,name', 'participant:id,pseudonym,guardian_consent_status'])
            // Waiting the longest first; a corrected photo goes back at its new date.
            ->orderBy('updated_at')
            ->orderBy('id')
            ->paginate(self::PER_PAGE);
    }

    /**
     * Number of photos per status (refused ones excluded: they never reach moderation).
     *
     * @return array<string, int>
     */
    public function counts(): array
    {
        /** @var array<string, int> $counts */
        $counts = Submission::query()
            ->where('status', '!=', SubmissionStatus::Refused->value)
            ->selectRaw('status, count(*) AS total')
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($total): int => (int) $total)
            ->all();

        return $counts;
    }

    /**
     * Checks of the current shot.
     *
     * @return array{distance_to_commune_m: float|null, gps_tolerance_respected: bool|null, accuracy_m: float|null, accuracy_good: bool|null, in_excluded_zone: bool, duplicates: list<array{id: int, title: string, pseudonym: string, distance_m: float, minutes_apart: int}>}
     */
    public function checks(Submission $submission): array
    {
        $revision = $submission->currentRevision;
        $accuracy = $revision?->accuracy_m !== null ? (float) $revision->accuracy_m : null;
        $distance = $revision?->distance_to_commune_m !== null ? (float) $revision->distance_to_commune_m : null;

        $duplicates = $revision === null ? [] : DB::select(
            "SELECT s2.id, s2.title, p.pseudonym,
                    ST_Distance(r1.location::geography, r2.location::geography) AS distance,
                    abs(extract(epoch FROM r1.captured_at - r2.captured_at)) / 60 AS minutes
             FROM contest_submission_revisions r1
             JOIN contest_submissions s2 ON s2.id <> r1.submission_id AND s2.status <> 'refused'
             JOIN contest_submission_revisions r2 ON r2.submission_id = s2.id AND r2.revision = s2.current_revision
             JOIN contest_participants p ON p.id = s2.participant_id
             WHERE r1.id = ?
               AND ST_DWithin(r1.location::geography, r2.location::geography, ?)
               AND abs(extract(epoch FROM r1.captured_at - r2.captured_at)) <= ?
             ORDER BY distance
             LIMIT 10",
            [$revision->id, self::DUPLICATE_DISTANCE_M, self::DUPLICATE_MINUTES * 60],
        );

        return [
            'distance_to_commune_m' => $distance,
            'gps_tolerance_respected' => $distance === null ? null : $distance <= $this->settings->gpsToleranceMeters(),
            'accuracy_m' => $accuracy,
            'accuracy_good' => $accuracy === null ? null : $accuracy <= self::GOOD_ACCURACY_M,
            'in_excluded_zone' => (bool) $revision?->in_excluded_zone,
            'duplicates' => array_map(fn (object $row): array => [
                'id' => (int) $row->id,
                'title' => $row->title,
                'pseudonym' => $row->pseudonym,
                'distance_m' => round((float) $row->distance, 1),
                'minutes_apart' => (int) round((float) $row->minutes),
            ], $duplicates),
        ];
    }

    /**
     * Point of the shot and outline of the commune (district of the map) for the panel's map.
     *
     * @return array{point: array<string, mixed>|null, commune: array<string, mixed>|null}
     */
    public function geometries(Submission $submission): array
    {
        $revision = $submission->currentRevision;
        if ($revision === null) {
            return ['point' => null, 'commune' => null];
        }
        $row = DB::selectOne(
            'SELECT ST_AsGeoJSON(r.location, 7) AS point,
                    (SELECT ST_AsGeoJSON(d.geometry, 6) FROM contest_communes cc JOIN districts d ON d.id = cc.district_id WHERE cc.id = ?) AS commune
             FROM contest_submission_revisions r
             WHERE r.id = ?',
            [$submission->commune_id, $revision->id],
        );

        return [
            'point' => $row?->point ? json_decode($row->point, true) : null,
            'commune' => $row?->commune ? json_decode($row->commune, true) : null,
        ];
    }

    /**
     * Final decision on the given sending. A photo that changed in the meantime (correction) or
     * that another moderator already decided on is refused with 409.
     */
    public function decide(Submission $submission, int $revision, ModerationDecision $decision, ?ModerationReason $reason, ?string $message, User $moderator): Submission
    {
        try {
            return DB::transaction(function () use ($submission, $revision, $decision, $reason, $message, $moderator): Submission {
                $locked = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();
                if ($locked->status !== SubmissionStatus::Submitted) {
                    throw new HttpException(409, 'Cette photo a déjà été traitée.');
                }
                if ($locked->current_revision !== $revision) {
                    throw new HttpException(409, 'Cette photo a été corrigée entre-temps : rechargez-la avant de décider.');
                }

                $entry = new SubmissionDecision;
                $entry->forceFill([
                    'submission_id' => $locked->id,
                    'revision' => $revision,
                    'moderator_id' => $moderator->id,
                    'decision' => $decision,
                    'reason_code' => $decision === ModerationDecision::Validated ? null : $reason,
                    'message' => $message !== null && trim($message) !== '' ? trim($message) : null,
                ])->save();

                $locked->status = $decision->status();
                $locked->save();

                $this->audit->record('moderated', 'contest_submission', $locked->id, $locked->journalLabel(), [
                    'decision' => $decision->label(),
                    'reason' => $entry->reason_code?->label(),
                    'revision' => $revision,
                ], actor: $moderator);

                return $locked;
            });
        } catch (UniqueConstraintViolationException) {
            throw new HttpException(409, 'Un autre modérateur vient de décider pour cette photo.');
        }
    }
}
