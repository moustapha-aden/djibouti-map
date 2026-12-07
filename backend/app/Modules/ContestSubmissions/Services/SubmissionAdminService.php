<?php

namespace App\Modules\ContestSubmissions\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Photo library of the administrators: every photo with its author, filters, export, and the
 * withdrawal / reinstatement of a photo (it leaves or comes back into the competition).
 */
class SubmissionAdminService
{
    /** Relations shown by AdminSubmissionResource. */
    public const RELATIONS = [
        'currentRevision',
        'commune.district:id,name',
        'commune.city:id,display_name',
        'neighborhood:id,name',
        'participant:id,user_id,first_name,last_name,pseudonym,birth_date,city_id,school_id',
        'participant.school:id,name',
        'team:id,name',
    ];

    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{status?: string|null, city_id?: int|null, commune_id?: int|null, category?: string|null, q?: string|null}  $filters
     * @return LengthAwarePaginator<int, Submission>
     */
    public function library(array $filters, int $perPage = 24): LengthAwarePaginator
    {
        return $this->query($filters)->with(self::RELATIONS)->withAvg('scores', 'total')->withCount('scores')->latest('id')->paginate($perPage);
    }

    /**
     * Same filters, every row, for the CSV export (read in chunks).
     *
     * @param  array{status?: string|null, city_id?: int|null, commune_id?: int|null, category?: string|null, q?: string|null}  $filters
     * @return iterable<Submission>
     */
    public function export(array $filters): iterable
    {
        return $this->query($filters)->with(self::RELATIONS)->withAvg('scores', 'total')->withCount('scores')->orderBy('id')->lazy(200);
    }

    /**
     * Number of photos per status for the same filters (status itself ignored).
     *
     * @param  array{city_id?: int|null, commune_id?: int|null, category?: string|null, q?: string|null}  $filters
     * @return array<string, int>
     */
    public function counts(array $filters): array
    {
        return $this->query([...$filters, 'status' => null])
            ->toBase()
            ->selectRaw('contest_submissions.status, count(*) AS total')
            ->groupBy('contest_submissions.status')
            ->pluck('total', 'status')
            ->map(fn ($total): int => (int) $total)
            ->all();
    }

    /** Takes a photo out of the competition (it stays visible here with the reason). */
    public function withdraw(Submission $submission, string $reason, User $actor): Submission
    {
        return DB::transaction(function () use ($submission, $reason, $actor): Submission {
            $submission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();
            if (! in_array($submission->status, [SubmissionStatus::Submitted, SubmissionStatus::Validated, SubmissionStatus::CorrectionRequested], true)) {
                throw new HttpException(409, 'Seule une photo en compétition (à modérer, à corriger ou validée) peut être retirée.');
            }
            $previous = $submission->status;
            $submission->forceFill([
                'status' => SubmissionStatus::Withdrawn,
                'withdrawn_reason' => $reason,
                'withdrawn_at' => now(),
                'withdrawn_by' => $actor->id,
            ])->save();

            $this->audit->record('withdrawn', 'contest_submission', $submission->id, $submission->journalLabel(), [
                'status' => ['old' => $previous->value, 'new' => SubmissionStatus::Withdrawn->value],
                'reason' => $reason,
            ], actor: $actor);

            return $submission;
        });
    }

    /** Puts a withdrawn photo back where moderation had left it. */
    public function reinstate(Submission $submission, User $actor): Submission
    {
        return DB::transaction(function () use ($submission, $actor): Submission {
            $submission = Submission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();
            if ($submission->status !== SubmissionStatus::Withdrawn) {
                throw new HttpException(409, 'Cette photo n\'est pas retirée.');
            }
            $decision = $submission->latestDecision()->first();
            $status = $decision !== null && $decision->revision === $submission->current_revision ? $decision->decision->status() : SubmissionStatus::Submitted;
            $submission->forceFill(['status' => $status, 'withdrawn_reason' => null, 'withdrawn_at' => null, 'withdrawn_by' => null])->save();

            $this->audit->record('reinstated', 'contest_submission', $submission->id, $submission->journalLabel(), [
                'status' => ['old' => SubmissionStatus::Withdrawn->value, 'new' => $status->value],
            ], actor: $actor);

            return $submission;
        });
    }

    /**
     * @param  array{status?: string|null, city_id?: int|null, commune_id?: int|null, category?: string|null, q?: string|null}  $filters
     * @return Builder<Submission>
     */
    private function query(array $filters): Builder
    {
        $search = trim((string) ($filters['q'] ?? ''));

        return Submission::query()
            ->when($filters['status'] ?? null, fn (Builder $query, string $status) => $query->where('contest_submissions.status', $status))
            ->when($filters['category'] ?? null, fn (Builder $query, string $category) => $query->where('category', $category))
            ->when($filters['commune_id'] ?? null, fn (Builder $query, int $communeId) => $query->where('commune_id', $communeId))
            ->when($filters['city_id'] ?? null, fn (Builder $query, int $cityId) => $query->whereHas('participant', fn (Builder $participant) => $participant->where('city_id', $cityId)))
            ->when($search !== '', fn (Builder $query) => $query->where(function (Builder $query) use ($search): void {
                $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search).'%';
                $query->whereLike('title', $like)
                    ->orWhereHas('participant', fn (Builder $participant) => $participant->whereLike('pseudonym', $like)->orWhereLike('first_name', $like)->orWhereLike('last_name', $like))
                    ->orWhereHas('team', fn (Builder $team) => $team->whereLike('name', $like));
            }));
    }
}
