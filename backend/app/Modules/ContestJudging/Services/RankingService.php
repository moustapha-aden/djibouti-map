<?php

namespace App\Modules\ContestJudging\Services;

use App\Modules\ContestCore\Services\ContestSettings;
use App\Modules\ContestJudging\Support\RankingCalculator;
use App\Modules\ContestSubmissions\Enums\SubmissionStatus;
use Illuminate\Support\Facades\DB;

/**
 * Ranking of the groups (plan, section 4.7; question Q9: national, filtered by city when asked).
 * Only validated photos count (a withdrawn photo has its own status). Administrators only: the
 * rows carry the names of the participants.
 */
class RankingService
{
    public function __construct(private readonly ContestSettings $settings) {}

    /**
     * @return array{groups: list<array<string, mixed>>, meta: array{judging_open: bool, photos: int, scored_photos: int, minimum: int, below_minimum: int}}
     */
    public function ranking(?int $cityId): array
    {
        $photos = DB::select(
            "SELECT s.id, s.title, s.team_id, s.participant_id,
                    t.name AS team_name, p.first_name, p.last_name, p.pseudonym,
                    c.display_name AS city_name, sc.name AS school_name, d.name AS commune_name,
                    COALESCE(array_to_string(array_agg(cs.total ORDER BY cs.id) FILTER (WHERE cs.id IS NOT NULL), ','), '') AS totals
             FROM contest_submissions s
             JOIN contest_participants p ON p.id = s.participant_id
             JOIN contest_cities c ON c.id = p.city_id
             LEFT JOIN contest_teams t ON t.id = s.team_id
             LEFT JOIN contest_schools sc ON sc.id = COALESCE(t.school_id, p.school_id)
             LEFT JOIN contest_communes cc ON cc.id = s.commune_id
             LEFT JOIN districts d ON d.id = cc.district_id
             LEFT JOIN contest_scores cs ON cs.submission_id = s.id
             WHERE s.status = ? AND (?::bigint IS NULL OR p.city_id = ?)
             GROUP BY s.id, t.name, p.first_name, p.last_name, p.pseudonym, c.display_name, sc.name, d.name
             ORDER BY s.id",
            [SubmissionStatus::Validated->value, $cityId, $cityId],
        );

        $groups = [];
        $byPhoto = [];
        $input = [];
        foreach ($photos as $photo) {
            $key = $photo->team_id !== null ? "team:{$photo->team_id}" : "solo:{$photo->participant_id}";
            $byPhoto[(int) $photo->id] = $photo;
            $groups[$key] ??= [
                'type' => $photo->team_id !== null ? 'team' : 'participant',
                'name' => $photo->team_id !== null ? $photo->team_name : trim("{$photo->first_name} {$photo->last_name}"),
                'pseudonym' => $photo->team_id !== null ? null : $photo->pseudonym,
                'city' => $photo->city_name,
                'school' => $photo->school_name,
                'communes' => [],
            ];
            if ($photo->commune_name !== null) {
                $groups[$key]['communes'][$photo->commune_name] = true;
            }
            $totals = $photo->totals === '' ? [] : array_map('intval', explode(',', $photo->totals));
            $input[] = ['group' => $key, 'photo' => (int) $photo->id, 'totals' => $totals];
        }

        $rows = array_map(function (array $row) use ($groups, $byPhoto): array {
            $group = $groups[$row['group']];
            $best = $row['best_photo'] !== null ? $byPhoto[$row['best_photo']] : null;

            return [
                'key' => $row['group'],
                'rank' => $row['rank'],
                'type' => $group['type'],
                'name' => $group['name'],
                'pseudonym' => $group['pseudonym'],
                'city' => $group['city'],
                'school' => $group['school'],
                'communes' => array_keys($group['communes']),
                'best' => $row['best'],
                'second' => $row['second'],
                'photos' => $row['photos'],
                'scored_photos' => $row['scored_photos'],
                'best_photo' => $best ? ['id' => (int) $best->id, 'title' => $best->title] : null,
            ];
        }, RankingCalculator::rank($input));

        $minimum = $this->settings->minScoresPerPhoto();
        $scoredPhotos = count(array_filter($input, fn (array $photo): bool => $photo['totals'] !== []));

        return [
            'groups' => $rows,
            'meta' => [
                'judging_open' => $this->settings->judgingOpen(),
                'photos' => count($input),
                'scored_photos' => $scoredPhotos,
                'minimum' => $minimum,
                'below_minimum' => count(array_filter($input, fn (array $photo): bool => count($photo['totals']) < $minimum)),
            ],
        ];
    }
}
