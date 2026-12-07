<?php

namespace App\Modules\ContestJudging\Support;

/**
 * Ranking rules of the contest (plan, section 4.7), without any database access:
 * - score of a photo = average of the totals (out of 30) given by the jurors who scored it;
 * - score of a group (a team, or a participant alone) = its best photo, ties broken by its
 *   second best photo (a group with a single scored photo loses against an equal group with two);
 * - a perfect tie shares the rank and skips the next ones (1, 1, 3);
 * - a group without any scored photo is listed after the others, without a rank.
 *
 * Scores are compared rounded to 2 decimals so that two equal averages are never split by
 * floating point noise.
 */
final class RankingCalculator
{
    /**
     * @param  list<array{group: string, photo: int, totals: list<int>}>  $photos  Validated photos with every juror's total.
     * @return list<array{group: string, rank: int|null, best: float|null, second: float|null, photos: int, scored_photos: int, best_photo: int|null}>
     */
    public static function rank(array $photos): array
    {
        $groups = [];
        foreach ($photos as $photo) {
            $group = $photo['group'];
            $groups[$group] ??= ['group' => $group, 'scores' => [], 'photos' => 0];
            $groups[$group]['photos']++;
            if ($photo['totals'] !== []) {
                $groups[$group]['scores'][$photo['photo']] = round(array_sum($photo['totals']) / count($photo['totals']), 2);
            }
        }

        $rows = array_map(function (array $group): array {
            $scores = $group['scores'];
            // Best first; equal scores keep the oldest photo first.
            uksort($scores, fn (int $a, int $b): int => [$scores[$b], $a] <=> [$scores[$a], $b]);
            $values = array_values($scores);

            return [
                'group' => $group['group'],
                'rank' => null,
                'best' => $values[0] ?? null,
                'second' => $values[1] ?? null,
                'photos' => $group['photos'],
                'scored_photos' => count($values),
                'best_photo' => array_key_first($scores),
            ];
        }, array_values($groups));

        usort($rows, function (array $a, array $b): int {
            return [$b['best'] !== null, $b['best'] ?? 0, $b['second'] !== null, $b['second'] ?? 0, $a['group']]
                <=> [$a['best'] !== null, $a['best'] ?? 0, $a['second'] !== null, $a['second'] ?? 0, $b['group']];
        });

        $previous = null;
        foreach ($rows as $index => &$row) {
            if ($row['best'] === null) {
                break;
            }
            $key = [$row['best'], $row['second']];
            $row['rank'] = $previous !== null && $previous['key'] === $key ? $previous['rank'] : $index + 1;
            $previous = ['key' => $key, 'rank' => $row['rank']];
        }
        unset($row);

        return $rows;
    }
}
