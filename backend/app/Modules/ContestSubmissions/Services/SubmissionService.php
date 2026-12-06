<?php

namespace App\Modules\ContestSubmissions\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Models\ContestParticipant;
use App\Modules\ContestCore\Models\ContestReservation;
use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestSubmissions\Enums\RefusalReason;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\ContestSubmissions\Models\SubmissionRevision;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Throwable;

/**
 * Reception of the contest photos. The phone already checked the position, but the server
 * computes everything again (distance to the sector in metres, excluded zones, cap,
 * reservation): what fails is kept as « Refusée » with its reason, without the photo.
 * Sending the same client_uuid twice never creates a duplicate (offline retries).
 */
class SubmissionService
{
    public const DISK = 'local';

    private const PHOTO_DIRECTORY = 'contest/photos';

    private const THUMBNAIL_DIRECTORY = 'contest/thumbnails';

    private const THUMBNAIL_SIDE = 480;

    /** Record fields written in the journal (never the story text or the position). */
    private const JOURNAL_FIELDS = ['category', 'title', 'status', 'refusal_reason', 'sector_id'];

    public function __construct(
        private readonly ContestSettings $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array{client_uuid: string, category: string, title: string, local_name?: string|null, local_language?: string|null, story: string, people_declaration: string, longitude: float, latitude: float, accuracy_m?: float|null, captured_at: string}  $data
     * @return array{submission: Submission, created: bool}
     */
    public function submit(ContestParticipant $participant, array $data, UploadedFile $photo, User $actor): array
    {
        $existing = Submission::query()->where('client_uuid', $data['client_uuid'])->first();
        if ($existing !== null) {
            if ($existing->participant_id !== $participant->id) {
                throw new HttpException(409, 'Cet identifiant d\'envoi est déjà utilisé.');
            }

            return ['submission' => $existing, 'created' => false];
        }
        if (! $participant->guardian_consent_status->allowsParticipation()) {
            throw new HttpException(403, 'L\'autorisation parentale est encore en attente : l\'envoi de photos sera possible une fois accordée.');
        }

        $stored = [];
        try {
            $submission = DB::transaction(function () use ($participant, $data, $photo, $actor, &$stored): Submission {
                // One participant at a time: the cap cannot be exceeded by two parallel uploads.
                ContestParticipant::query()->whereKey($participant->id)->lockForUpdate()->first();

                $teamId = $participant->membership()->value('team_id');
                $reservation = $this->groupReservation($participant, $teamId);
                $checks = $this->checks($reservation?->sector_id, (int) $participant->city_id, (float) $data['longitude'], (float) $data['latitude']);

                $refusal = match (true) {
                    $reservation === null => RefusalReason::NoReservation,
                    $checks['in_excluded_zone'] => RefusalReason::ExcludedZone,
                    $checks['distance'] === null || $checks['distance'] > $this->settings->gpsToleranceMeters() => RefusalReason::OutsideSector,
                    $this->countedPhotos($participant) >= $this->settings->maxPhotosPerParticipant() => RefusalReason::CapReached,
                    default => null,
                };

                $submission = new Submission;
                $submission->forceFill([
                    'client_uuid' => $data['client_uuid'],
                    'participant_id' => $participant->id,
                    'team_id' => $teamId,
                    'sector_id' => $reservation?->sector_id,
                    'category' => $data['category'],
                    'title' => $data['title'],
                    'local_name' => $data['local_name'] ?? null,
                    'local_language' => $data['local_language'] ?? null,
                    'story' => $data['story'],
                    'people_declaration' => $data['people_declaration'],
                    'status' => $refusal === null ? SubmissionStatus::Submitted : SubmissionStatus::Refused,
                    'refusal_reason' => $refusal,
                    'current_revision' => 1,
                ])->save();

                if ($refusal === null) {
                    $stored = $this->storePhoto($photo, $data['client_uuid'].'-r1');
                }
                $this->createRevision($submission, 1, $data, $checks, $stored);

                $this->audit->record($refusal === null ? 'submitted' : 'refused', 'contest_submission', $submission->id, $submission->journalLabel(), [
                    ...AuditLogger::snapshot($submission->getAttributes(), self::JOURNAL_FIELDS),
                    'distance_to_sector_m' => $checks['distance'] !== null ? round($checks['distance'], 1) : null,
                    'photo' => $refusal === null ? 'ajoutée' : 'non conservée',
                ], actor: $actor);

                return $submission;
            });
        } catch (Throwable $exception) {
            $this->deleteFiles($stored);
            throw $exception;
        }

        return ['submission' => $submission, 'created' => true];
    }

    /**
     * Correction asked by a moderator: the record is kept, the text can be edited and, with a
     * new photo, a new revision is added (question Q6). A new shot must pass the checks again.
     *
     * @param  array{category?: string, title?: string, local_name?: string|null, local_language?: string|null, story?: string, people_declaration?: string, longitude?: float, latitude?: float, accuracy_m?: float|null, captured_at?: string}  $data
     */
    public function correct(Submission $submission, ContestParticipant $participant, array $data, ?UploadedFile $photo, User $actor): Submission
    {
        if ($submission->participant_id !== $participant->id) {
            throw new HttpException(403, 'Cette photo n\'est pas la vôtre.');
        }
        if ($submission->status !== SubmissionStatus::CorrectionRequested) {
            throw new HttpException(409, 'Cette photo n\'attend pas de correction.');
        }

        $stored = [];
        try {
            return DB::transaction(function () use ($submission, $participant, $data, $photo, $actor, &$stored): Submission {
                $submission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();
                $text = array_intersect_key($data, array_flip(['category', 'title', 'local_name', 'local_language', 'story', 'people_declaration']));
                $submission->forceFill($text);

                if ($photo !== null) {
                    $checks = $this->checks($submission->sector_id, (int) $participant->city_id, (float) $data['longitude'], (float) $data['latitude']);
                    if ($checks['in_excluded_zone']) {
                        throw ValidationException::withMessages(['photo' => RefusalReason::ExcludedZone->label()]);
                    }
                    if ($checks['distance'] === null || $checks['distance'] > $this->settings->gpsToleranceMeters()) {
                        throw ValidationException::withMessages(['photo' => RefusalReason::OutsideSector->label()]);
                    }
                    $revision = $submission->current_revision + 1;
                    $stored = $this->storePhoto($photo, "{$submission->client_uuid}-r{$revision}");
                    $this->createRevision($submission, $revision, $data, $checks, $stored);
                    $submission->current_revision = $revision;
                }

                $submission->status = SubmissionStatus::Submitted;
                $submission->save();

                $this->audit->record('corrected', 'contest_submission', $submission->id, $submission->journalLabel(), [
                    'fields' => array_keys($text),
                    'revision' => $submission->current_revision,
                    'photo' => $photo !== null ? 'modifiée' : 'inchangée',
                ], actor: $actor);

                return $submission;
            });
        } catch (Throwable $exception) {
            $this->deleteFiles($stored);
            throw $exception;
        }
    }

    /**
     * @return Collection<int, Submission>
     */
    public function listFor(ContestParticipant $participant): Collection
    {
        return Submission::query()
            ->where('participant_id', $participant->id)
            ->with(['currentRevision', 'sector:id,code,name', 'latestDecision'])
            ->latest('id')
            ->get();
    }

    /** Photos counted in the cap (every status except « Refusée », question Q5). */
    public function countedPhotos(ContestParticipant $participant): int
    {
        return Submission::query()->where('participant_id', $participant->id)->whereIn('status', SubmissionStatus::countedInCap())->count();
    }

    /**
     * Sector to photograph and excluded zones, kept on the phone for the offline checks.
     *
     * @return array{sector: array<string, mixed>|null, excluded_zones: list<array<string, mixed>>, gps_tolerance_m: int, max_photos: int, photos_counted: int}
     */
    public function territory(ContestParticipant $participant): array
    {
        $teamId = $participant->membership()->value('team_id');
        $reservation = $this->groupReservation($participant, $teamId);
        $sector = null;
        if ($reservation !== null) {
            $row = DB::selectOne(
                'SELECT s.id, s.code, s.name, s.version, ST_AsGeoJSON(s.geometry, 6) AS geometry FROM contest_sectors s WHERE s.id = ?',
                [$reservation->sector_id],
            );
            $sector = $row ? ['id' => (int) $row->id, 'code' => $row->code, 'name' => $row->name, 'version' => (int) $row->version, 'geometry' => json_decode($row->geometry, true)] : null;
        }
        $zones = DB::select(
            'SELECT name, ST_AsGeoJSON(geometry, 6) AS geometry FROM contest_excluded_zones WHERE city_id IS NULL OR city_id = ? ORDER BY id',
            [$participant->city_id],
        );

        return [
            'sector' => $sector,
            'excluded_zones' => array_map(fn (object $zone): array => ['name' => $zone->name, 'geometry' => json_decode($zone->geometry, true)], $zones),
            'gps_tolerance_m' => $this->settings->gpsToleranceMeters(),
            'max_photos' => $this->settings->maxPhotosPerParticipant(),
            'photos_counted' => $this->countedPhotos($participant),
        ];
    }

    /** True when the group already sent photos with its reservation (question Q2: it can no longer change sector). */
    public static function groupHasPhotos(ContestParticipant $participant, ?int $teamId): bool
    {
        return Submission::query()
            ->when($teamId !== null, fn ($query) => $query->where('team_id', $teamId), fn ($query) => $query->where('participant_id', $participant->id)->whereNull('team_id'))
            ->whereIn('status', SubmissionStatus::countedInCap())
            ->exists();
    }

    private function groupReservation(ContestParticipant $participant, ?int $teamId): ?ContestReservation
    {
        return ContestReservation::query()
            ->when($teamId !== null, fn ($query) => $query->where('team_id', $teamId), fn ($query) => $query->where('participant_id', $participant->id))
            ->first();
    }

    /**
     * Distance (metres, 0 inside) to the current version of the sector and excluded zones.
     *
     * @return array{sector_version_id: int|null, distance: float|null, in_excluded_zone: bool}
     */
    private function checks(?int $sectorId, int $cityId, float $longitude, float $latitude): array
    {
        $point = 'ST_SetSRID(ST_MakePoint(?, ?), 4326)';
        $version = $sectorId === null ? null : DB::selectOne(
            "SELECT v.id, ST_Distance(v.geometry::geography, {$point}::geography) AS distance
             FROM contest_sector_versions v JOIN contest_sectors s ON s.id = v.sector_id AND v.version = s.version
             WHERE s.id = ?",
            [$longitude, $latitude, $sectorId],
        );
        $inZone = (bool) DB::selectOne(
            "SELECT EXISTS (SELECT 1 FROM contest_excluded_zones WHERE (city_id IS NULL OR city_id = ?) AND ST_Intersects(geometry, {$point})) AS inside",
            [$cityId, $longitude, $latitude],
        )->inside;

        return [
            'sector_version_id' => $version !== null ? (int) $version->id : null,
            'distance' => $version !== null ? (float) $version->distance : null,
            'in_excluded_zone' => $inZone,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array{sector_version_id: int|null, distance: float|null, in_excluded_zone: bool}  $checks
     * @param  array{photo?: string, thumbnail?: string, sha256?: string}  $stored
     */
    private function createRevision(Submission $submission, int $revision, array $data, array $checks, array $stored): void
    {
        $model = new SubmissionRevision;
        $model->forceFill([
            'submission_id' => $submission->id,
            'revision' => $revision,
            'photo_path' => $stored['photo'] ?? null,
            'thumbnail_path' => $stored['thumbnail'] ?? null,
            'photo_sha256' => $stored['sha256'] ?? null,
            'location' => DB::raw(sprintf('ST_SetSRID(ST_MakePoint(%.8F, %.8F), 4326)', (float) $data['longitude'], (float) $data['latitude'])),
            'accuracy_m' => $data['accuracy_m'] ?? null,
            'captured_at' => Carbon::parse($data['captured_at']),
            'received_at' => now(),
            'sector_version_id' => $checks['sector_version_id'],
            'distance_to_sector_m' => $checks['distance'] !== null ? round($checks['distance'], 1) : null,
            'in_excluded_zone' => $checks['in_excluded_zone'],
        ])->save();
    }

    /**
     * Stores the photo (private disk, named by UUID) and a small JPEG thumbnail.
     *
     * @return array{photo: string, thumbnail: string|null, sha256: string}
     */
    private function storePhoto(UploadedFile $photo, string $name): array
    {
        $contents = (string) file_get_contents((string) $photo->getRealPath());
        $path = self::PHOTO_DIRECTORY."/{$name}.jpg";
        Storage::disk(self::DISK)->put($path, $contents);

        $thumbnail = $this->thumbnail($contents);
        $thumbnailPath = null;
        if ($thumbnail !== null) {
            $thumbnailPath = self::THUMBNAIL_DIRECTORY."/{$name}.jpg";
            Storage::disk(self::DISK)->put($thumbnailPath, $thumbnail);
        }

        return ['photo' => $path, 'thumbnail' => $thumbnailPath, 'sha256' => hash('sha256', $contents)];
    }

    private function thumbnail(string $contents): ?string
    {
        $image = @imagecreatefromstring($contents);
        if ($image === false) {
            return null;
        }
        $scaled = imagescale($image, self::THUMBNAIL_SIDE);
        if ($scaled === false) {
            return null;
        }
        ob_start();
        imagejpeg($scaled, null, 78);

        return (string) ob_get_clean();
    }

    /**
     * @param  array{photo?: string, thumbnail?: string|null, sha256?: string}  $stored
     */
    private function deleteFiles(array $stored): void
    {
        foreach (['photo', 'thumbnail'] as $key) {
            if (! empty($stored[$key])) {
                Storage::disk(self::DISK)->delete($stored[$key]);
            }
        }
    }
}
