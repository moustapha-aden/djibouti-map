<?php

namespace App\Modules\ContestJudging\Services;

use App\Models\User;
use App\Modules\Administration\Services\AuditLogger;
use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestJudging\Models\Score;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use App\Modules\ContestSubmissions\Models\Submission;
use App\Modules\Users\Enums\UserRole;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Jury of the contest (plan, section 4.6): validated photos only, shown without anything about
 * their author; three whole marks from 0 to 10; a juror only ever sees their own scores and can
 * change them while judging is open.
 */
class JudgingService
{
    public function __construct(
        private readonly ContestSettings $settings,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * Photos to judge, with the position of the shot and the juror's own score sheet.
     *
     * @param  array{filter?: string|null, city_id?: int|null}  $filters  filter: all | to_score | scored
     * @return Collection<int, Submission>
     */
    public function photos(User $juror, array $filters): Collection
    {
        $filter = $filters['filter'] ?? 'all';

        return $this->judgeable()
            ->select('contest_submissions.*')
            ->selectRaw('ST_X(r.location) AS longitude, ST_Y(r.location) AS latitude')
            ->join('contest_submission_revisions as r', function ($join): void {
                $join->on('r.submission_id', '=', 'contest_submissions.id')->whereColumn('r.revision', 'contest_submissions.current_revision');
            })
            ->when($filters['city_id'] ?? null, fn (Builder $query, $cityId) => $query->whereHas('commune', fn (Builder $commune) => $commune->where('city_id', $cityId)))
            ->when($filter === 'to_score', fn (Builder $query) => $query->whereDoesntHave('scores', fn (Builder $score) => $score->where('juror_id', $juror->id)))
            ->when($filter === 'scored', fn (Builder $query) => $query->whereHas('scores', fn (Builder $score) => $score->where('juror_id', $juror->id)))
            ->with(['currentRevision', 'commune.district:id,name', 'neighborhood:id,name', 'scores' => fn ($score) => $score->where('juror_id', $juror->id)])
            ->orderBy('contest_submissions.id')
            ->get();
    }

    public function photo(Submission $submission, User $juror): Submission
    {
        $this->ensureJudgeable($submission);

        return $submission->load(['currentRevision', 'commune.district:id,name', 'neighborhood:id,name', 'scores' => fn ($score) => $score->where('juror_id', $juror->id)]);
    }

    /**
     * @return array{scored: int, total: int, judging_open: bool}
     */
    public function progress(User $juror): array
    {
        return [
            'scored' => Score::query()->where('juror_id', $juror->id)->whereHas('submission', fn (Builder $query) => $query->where('status', SubmissionStatus::Validated->value))->count(),
            'total' => $this->judgeable()->count(),
            'judging_open' => $this->settings->judgingOpen(),
        ];
    }

    /**
     * Creates or changes the juror's score sheet (journaled with the total only).
     *
     * @param  array{photo_quality: int, heritage_interest: int, story_quality: int}  $marks
     */
    public function score(Submission $submission, User $juror, array $marks): Score
    {
        if (! $this->settings->judgingOpen()) {
            throw new HttpException(409, 'La notation est fermée : les notes ne peuvent plus être modifiées.');
        }
        $this->ensureJudgeable($submission);

        return DB::transaction(function () use ($submission, $juror, $marks): Score {
            $score = Score::query()->where('submission_id', $submission->id)->where('juror_id', $juror->id)->lockForUpdate()->first();
            $before = $score?->total;
            $score ??= new Score(['submission_id' => $submission->id, 'juror_id' => $juror->id]);
            $score->forceFill([
                'photo_quality' => (int) $marks['photo_quality'],
                'heritage_interest' => (int) $marks['heritage_interest'],
                'story_quality' => (int) $marks['story_quality'],
            ])->save();
            $score->refresh();

            $this->audit->record($before === null ? 'scored' : 'score_changed', 'contest_submission', $submission->id, $submission->journalLabel(), [
                'total' => $before === null ? $score->total : ['old' => $before, 'new' => $score->total],
            ], actor: $juror);

            return $score;
        });
    }

    /**
     * Progress of every juror, for the administrators.
     *
     * @return array{total: int, minimum: int, below_minimum: int, judging_open: bool, jurors: list<array{id: int, name: string|null, is_active: bool, scored: int}>}
     */
    public function jurorsProgress(): array
    {
        $scored = Score::query()
            ->whereHas('submission', fn (Builder $query) => $query->where('status', SubmissionStatus::Validated->value))
            ->selectRaw('juror_id, count(*) AS total')
            ->groupBy('juror_id')
            ->pluck('total', 'juror_id');
        $minimum = $this->settings->minScoresPerPhoto();

        return [
            'total' => $this->judgeable()->count(),
            'minimum' => $minimum,
            'below_minimum' => self::photosBelowMinimum($minimum),
            'judging_open' => $this->settings->judgingOpen(),
            'jurors' => User::query()
                ->where('role', UserRole::Juror->value)
                ->orderBy('name')
                ->get(['id', 'name', 'is_active'])
                ->map(fn (User $user): array => ['id' => $user->id, 'name' => $user->name, 'is_active' => (bool) $user->is_active, 'scored' => (int) ($scored[$user->id] ?? 0)])
                ->all(),
        ];
    }

    /** Validated photos that have fewer scores than the given minimum (question Q10). */
    public static function photosBelowMinimum(int $minimum): int
    {
        return Submission::query()
            ->where('status', SubmissionStatus::Validated->value)
            ->whereRaw('(SELECT count(*) FROM contest_scores s WHERE s.submission_id = contest_submissions.id) < ?', [$minimum])
            ->count();
    }

    /**
     * Photos the jury sees: validated and not withdrawn (a withdrawn photo has its own status).
     *
     * @return Builder<Submission>
     */
    private function judgeable(): Builder
    {
        return Submission::query()->where('contest_submissions.status', SubmissionStatus::Validated->value);
    }

    private function ensureJudgeable(Submission $submission): void
    {
        if ($submission->status !== SubmissionStatus::Validated) {
            throw new HttpException(404, 'Cette photo n\'est pas soumise au jury.');
        }
    }
}
